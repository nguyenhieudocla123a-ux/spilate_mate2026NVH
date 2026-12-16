/**
 * Generates EMVCo / NAPAS 247 compliant VietQR payload strings on-device
 * matching VietQrService.java (CRC-16/CCITT-FALSE, poly 0x1021, init 0xFFFF).
 */

const NAPAS_AID = 'A000000727';
const SERVICE_QRIBFTTA = 'QRIBFTTA';

function tlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

function sanitizeAscii(input: string): string {
  return input
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
}

export function crc16CcittFalse(data: string): string {
  let crc = 0xffff;
  for (let i = 0; i < data.length; i += 1) {
    const code = data.charCodeAt(i) & 0xff;
    crc ^= code << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function buildVietQrPayload({
  bankBin,
  accountNo,
  amount,
  description,
}: {
  bankBin: string;
  accountNo: string;
  amount?: number;
  description?: string;
}): string | null {
  const cleanBin = (bankBin || '').replace(/\s+/g, '');
  const cleanAcc = (accountNo || '').replace(/\s+/g, '');
  if (!cleanBin || !cleanAcc) {
    return null;
  }

  const beneficiaryInfo = tlv('00', cleanBin) + tlv('01', cleanAcc);
  const merchantAccountInfo =
    tlv('00', NAPAS_AID) + tlv('01', beneficiaryInfo) + tlv('02', SERVICE_QRIBFTTA);

  const hasAmount = typeof amount === 'number' && Number.isFinite(amount) && amount > 0;
  let body = '';
  body += tlv('00', '01'); // Payload Format Indicator
  body += tlv('01', hasAmount ? '12' : '11'); // 12 = Dynamic QR with amount, 11 = Static QR
  body += tlv('38', merchantAccountInfo);
  body += tlv('53', '704'); // Currency: VND

  if (hasAmount) {
    body += tlv('54', String(Math.round(amount!)));
  }

  body += tlv('58', 'VN');

  if (description) {
    const cleanDesc = sanitizeAscii(description).slice(0, 50);
    if (cleanDesc.length > 0) {
      body += tlv('62', tlv('08', cleanDesc));
    }
  }

  body += '6304';
  const crc = crc16CcittFalse(body);
  return `${body}${crc}`;
}
