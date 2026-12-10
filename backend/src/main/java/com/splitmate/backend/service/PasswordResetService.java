package com.splitmate.backend.service;

import com.splitmate.backend.entity.PasswordResetOtp;
import com.splitmate.backend.entity.User;
import com.splitmate.backend.repository.PasswordResetOtpRepository;
import com.splitmate.backend.repository.UserRepository;
import jakarta.mail.*;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Properties;

/**
 * Handles Forgot-Password OTP generation, email delivery (via Jakarta Mail SMTP when configured,
 * or dev-mode fallback for local testing), OTP verification, and password reset.
 */
@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final int OTP_TTL_SECONDS = 300; // 5 minutes
    private static final int RESEND_COOLDOWN_SECONDS = 45;
    private static final int MAX_ATTEMPTS = 5;

    public record SendOtpResult(
            String message,
            String email,
            int expiresInSeconds,
            boolean devMode,
            String devOtp
    ) {}

    public record VerifyOtpResult(
            boolean valid,
            String message
    ) {}

    private final UserRepository userRepo;
    private final PasswordResetOtpRepository otpRepo;
    private final PasswordEncoder passwordEncoder;
    private final SecureRandom secureRandom = new SecureRandom();

    private final String mailHost;
    private final int mailPort;
    private final String mailUsername;
    private final String mailPassword;
    private final String mailFrom;

    public PasswordResetService(
            UserRepository userRepo,
            PasswordResetOtpRepository otpRepo,
            PasswordEncoder passwordEncoder,
            @Value("${app.mail.host:smtp.gmail.com}") String mailHost,
            @Value("${app.mail.port:587}") int mailPort,
            @Value("${app.mail.username:}") String mailUsername,
            @Value("${app.mail.password:}") String mailPassword,
            @Value("${app.mail.from:}") String mailFrom
    ) {
        this.userRepo = userRepo;
        this.otpRepo = otpRepo;
        this.passwordEncoder = passwordEncoder;
        this.mailHost = mailHost != null ? mailHost.trim() : "smtp.gmail.com";
        this.mailPort = mailPort;
        this.mailUsername = mailUsername != null ? mailUsername.trim() : "";
        this.mailPassword = mailPassword != null ? mailPassword.trim() : "";
        this.mailFrom = (mailFrom != null && !mailFrom.isBlank()) ? mailFrom.trim() : this.mailUsername;
    }

    public SendOtpResult sendOtp(String rawEmail) {
        String email = normalizeEmail(rawEmail);
        User user = userRepo.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Không tìm thấy tài khoản nào với email này."
                ));

        Instant now = Instant.now();
        otpRepo.findTopByEmailAndUsedFalseOrderByCreatedAtDesc(email).ifPresent(existing -> {
            long elapsed = Duration.between(existing.getCreatedAt(), now).getSeconds();
            if (elapsed >= 0 && elapsed < RESEND_COOLDOWN_SECONDS && existing.getExpiresAt().isAfter(now)) {
                long wait = RESEND_COOLDOWN_SECONDS - elapsed;
                throw new ResponseStatusException(
                        HttpStatus.TOO_MANY_REQUESTS,
                        "Vui lòng đợi " + wait + " giây trước khi gửi lại mã OTP."
                );
            }
            // Mark previous active OTP as used before issuing a fresh code
            existing.setUsed(true);
            otpRepo.save(existing);
        });

        String code = String.format("%06d", secureRandom.nextInt(1_000_000));
        PasswordResetOtp entity = new PasswordResetOtp();
        entity.setEmail(email);
        entity.setOtpHash(passwordEncoder.encode(code));
        entity.setExpiresAt(now.plusSeconds(OTP_TTL_SECONDS));
        entity.setCreatedAt(now);
        otpRepo.save(entity);

        boolean smtpConfigured = !mailUsername.isBlank() && !mailPassword.isBlank();
        if (smtpConfigured) {
            try {
                dispatchEmail(email, user.getName(), code);
                return new SendOtpResult(
                        "Mã OTP 6 số đã được gửi tới " + email + ". Kiểm tra hộp thư (hoặc thư rác) nhé!",
                        email,
                        OTP_TTL_SECONDS,
                        false,
                        null
                );
            } catch (MessagingException ex) {
                log.error("Failed to send OTP email to {}: {}", email, ex.getMessage());
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "Không gửi được email OTP qua SMTP: " + ex.getMessage()
                );
            }
        }

        // Dev/Local fallback when MAIL_USERNAME/MAIL_PASSWORD are not yet configured in .env
        log.info("[SplitMate OTP Dev] Email={} | OTP={} (hiệu lực {}s)", email, code, OTP_TTL_SECONDS);
        return new SendOtpResult(
                "Đã tạo mã OTP (Chế độ Dev vì backend chưa cấu hình Gmail SMTP trong .env).",
                email,
                OTP_TTL_SECONDS,
                true,
                code
        );
    }

    public VerifyOtpResult verifyOtp(String rawEmail, String rawOtp) {
        PasswordResetOtp entity = validateOtpInternal(rawEmail, rawOtp);
        if (!entity.isVerified()) {
            entity.setVerified(true);
            otpRepo.save(entity);
        }
        return new VerifyOtpResult(true, "Mã OTP hợp lệ! Hãy nhập mật khẩu mới.");
    }

    public void resetPassword(String rawEmail, String rawOtp, String newPassword) {
        String email = normalizeEmail(rawEmail);
        if (newPassword == null || newPassword.length() < 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mật khẩu mới cần tối thiểu 6 ký tự.");
        }

        PasswordResetOtp entity = validateOtpInternal(email, rawOtp);
        User user = userRepo.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy người dùng."));

        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepo.save(user);

        entity.setVerified(true);
        entity.setUsed(true);
        otpRepo.save(entity);
    }

    private PasswordResetOtp validateOtpInternal(String rawEmail, String rawOtp) {
        String email = normalizeEmail(rawEmail);
        String otp = rawOtp != null ? rawOtp.trim() : "";
        if (!otp.matches("\\d{6}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mã OTP phải gồm đúng 6 chữ số.");
        }

        PasswordResetOtp entity = otpRepo.findTopByEmailAndUsedFalseOrderByCreatedAtDesc(email)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Chưa có mã OTP hợp lệ hoặc mã đã được sử dụng. Hãy gửi lại mã mới."
                ));

        if (entity.getExpiresAt().isBefore(Instant.now())) {
            entity.setUsed(true);
            otpRepo.save(entity);
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Mã OTP đã hết hạn (quá 5 phút). Vui lòng yêu cầu mã mới."
            );
        }

        if (entity.getAttempts() >= MAX_ATTEMPTS) {
            entity.setUsed(true);
            otpRepo.save(entity);
            throw new ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Bạn đã nhập sai OTP quá 5 lần. Vui lòng gửi lại mã mới."
            );
        }

        if (!passwordEncoder.matches(otp, entity.getOtpHash())) {
            int nextAttempts = entity.getAttempts() + 1;
            entity.setAttempts(nextAttempts);
            if (nextAttempts >= MAX_ATTEMPTS) {
                entity.setUsed(true);
            }
            otpRepo.save(entity);
            int remaining = Math.max(0, MAX_ATTEMPTS - nextAttempts);
            String msg = remaining > 0
                    ? "Mã OTP không đúng (còn " + remaining + " lần thử)."
                    : "Nhập sai OTP quá 5 lần. Vui lòng gửi lại mã mới.";
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, msg);
        }

        return entity;
    }

    protected void dispatchEmail(String toEmail, String userName, String otp) throws MessagingException {
        Properties props = new Properties();
        props.put("mail.smtp.auth", "true");
        props.put("mail.smtp.starttls.enable", "true");
        props.put("mail.smtp.host", mailHost);
        props.put("mail.smtp.port", String.valueOf(mailPort));
        props.put("mail.smtp.connectiontimeout", "8000");
        props.put("mail.smtp.timeout", "8000");

        Session session = Session.getInstance(props, new Authenticator() {
            @Override
            protected PasswordAuthentication getPasswordAuthentication() {
                return new PasswordAuthentication(mailUsername, mailPassword);
            }
        });

        MimeMessage msg = new MimeMessage(session);
        msg.setFrom(new InternetAddress(mailFrom));
        msg.setRecipients(Message.RecipientType.TO, InternetAddress.parse(toEmail));
        msg.setSubject("[SplitMate] Mã OTP khôi phục mật khẩu: " + otp, StandardCharsets.UTF_8.name());

        String greetingName = (userName != null && !userName.isBlank()) ? userName : "bạn";
        String html = """
                <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #F4FBF8; border-radius: 16px;">
                  <h2 style="color: #00A87E; margin-top: 0;">SplitMate — Xác nhận OTP</h2>
                  <p style="color: #1E293B; font-size: 14px;">Xin chào <strong>%s</strong>,</p>
                  <p style="color: #475569; font-size: 14px;">Mã OTP để đặt lại mật khẩu tài khoản SplitMate của bạn là:</p>
                  <div style="background: #FFFFFF; border: 2px solid #00D49F; border-radius: 14px; padding: 16px; text-align: center; margin: 18px 0;">
                    <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #0F172A;">%s</span>
                  </div>
                  <p style="color: #64748B; font-size: 12px;">Mã có hiệu lực trong <strong>5 phút</strong>. Nếu bạn không yêu cầu đổi mật khẩu, hãy bỏ qua email này.</p>
                </div>
                """.formatted(greetingName, otp);

        msg.setContent(html, "text/html; charset=UTF-8");
        Transport.send(msg);
    }

    private String normalizeEmail(String rawEmail) {
        if (rawEmail == null || rawEmail.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vui lòng nhập email.");
        }
        return rawEmail.trim().toLowerCase();
    }
}
