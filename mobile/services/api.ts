import Constants from 'expo-constants';
import { Platform } from 'react-native';

function isAndroidEmulator(): boolean {
  if (Platform.OS !== 'android') return false;
  const c = (Platform.constants || {}) as Record<string, unknown>;
  const fingerprint = String(c.Fingerprint || '').toLowerCase();
  const model = String(c.Model || '').toLowerCase();
  const brand = String(c.Brand || '').toLowerCase();
  const hardware = String(c.Hardware || '').toLowerCase();
  return (
    fingerprint.includes('generic') ||
    fingerprint.includes('emulator') ||
    model.includes('sdk_gphone') ||
    model.includes('emulator') ||
    brand === 'generic' ||
    hardware === 'ranchu' ||
    hardware === 'goldfish'
  );
}

function resolveApiBaseUrl(): string {
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const lanIp = hostUri.split(':')[0];
    if (lanIp) {
      const normalizedHost =
        (lanIp === 'localhost' || lanIp === '127.0.0.1') && isAndroidEmulator()
          ? '10.0.2.2'
          : lanIp;
      return `http://${normalizedHost}:8080/api`;
    }
  }
  const fallbackHost = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  return `http://${fallbackHost}:8080/api`;
}

export const API_BASE_URL = resolveApiBaseUrl();

export interface UserDto {
  id: string;
  name: string;
  email: string;
  bankBin?: string;
  bankShortName?: string;
  bankAccountNo?: string;
  bankAccountName?: string;
  avatarUrl?: string;
  phoneNumber?: string;
  bio?: string;
}

export interface GroupDto {
  id: string;
  name: string;
  emoji: string;
  inviteCode: string;
}

export interface GroupMemberDto {
  id: string;
  displayName: string;
  role: 'ADMIN' | 'MEMBER';
  user?: UserDto;
}

export interface SimplifiedDebtDto {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amount: number;
  toBankShortName?: string;
  toBankAccountNo?: string;
  vietQrPayload?: string;
}

export interface ExpenseDto {
  id: string;
  title: string;
  totalAmount: number;
  splitType: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARE' | 'ITEMIZED' | 'WHEEL';
  receiptUrl?: string;
  location?: string;
  note?: string;
  createdAt: string;
  paidByMember?: GroupMemberDto;
}

export interface ExpenseDetailDto {
  id: string;
  title: string;
  totalAmount: number;
  splitType: 'EQUAL' | 'EXACT' | 'PERCENT' | 'SHARE' | 'ITEMIZED' | 'WHEEL';
  paidByMemberId: string;
  paidByName: string;
  receiptUrl?: string;
  location?: string;
  note?: string;
  photoUrls: string[];
  splits: { memberId: string; memberName: string; amount: number }[];
  createdAt: string;
}

export interface ScannedReceiptDto {
  title: string;
  totalAmount: number;
  extraAmount: number;
  items: { name: string; price: number }[];
  demoMode: boolean;
}

export interface BankLookupDto {
  valid: boolean;
  accountNumber: string;
  accountName?: string | null;
  message: string;
  demoMode: boolean;
}

export interface NotificationItemDto {
  id: string;
  groupId: string;
  groupName: string;
  actorName: string;
  action: string;
  message: string;
  createdAt: string;
}

export interface ActivityLogDto {
  id: string;
  actorName: string;
  action: string;
  description: string;
  createdAt: string;
}

function toCleanHttpError(status: number, rawBody: string): string {
  const trimmed = (rawBody || '').trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { message?: string; error?: string };
      const msg = (parsed.message || '').trim();
      const genericErrors = new Set([
        'Internal Server Error',
        'Bad Request',
        'Unauthorized',
        'Forbidden',
        'Not Found',
        'No message available',
      ]);
      if (
        msg &&
        !genericErrors.has(msg) &&
        !msg.includes('/api/') &&
        !msg.includes('Exception')
      ) {
        return msg;
      }
    } catch {
      // Ignore malformed JSON body
    }
  } else if (trimmed && trimmed.length < 160 && !trimmed.startsWith('<') && !trimmed.includes('Exception')) {
    return trimmed;
  }

  if (status === 401 || status === 403) {
    return 'Phiên đăng nhập đã hết hạn hoặc bạn chưa có quyền thực hiện.';
  }
  if (status === 404) {
    return 'Không tìm thấy dữ liệu phù hợp.';
  }
  if (status === 400) {
    return 'Thông tin chưa hợp lệ, vui lòng kiểm tra lại.';
  }
  if (status >= 500) {
    return 'Máy chủ đang xử lý chưa trôi, vui lòng thử lại sau.';
  }
  return 'Có sự cố kết nối, vui lòng thử lại.';
}

async function request<T>(path: string, token: string | null, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Không kết nối được server (quá thời gian chờ). Hãy kiểm tra backend Spring Boot ở cổng 8080.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(toCleanHttpError(res.status, text));
  }
  return res.json() as Promise<T>;
}

export const api = {
  register: (name: string, email: string, password: string) =>
    request<{ accessToken: string; user: UserDto }>('/auth/register', null, {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),

  login: (email: string, password: string) =>
    request<{ accessToken: string; user: UserDto }>('/auth/login', null, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  googleLogin: (idToken: string) =>
    request<{ accessToken: string; user: UserDto }>('/auth/google', null, {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }),

  me: (token: string) => request<UserDto>('/auth/me', token),

  forgotPassword: (email: string) =>
    request<{
      message: string;
      email: string;
      expiresInSeconds: number;
      devMode: boolean;
      devOtp?: string | null;
    }>('/auth/forgot-password', null, {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  verifyResetOtp: (email: string, otp: string) =>
    request<{ valid: boolean; message: string }>('/auth/verify-otp', null, {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    }),

  resetPassword: (email: string, otp: string, newPassword: string) =>
    request<{ success: boolean; message: string }>('/auth/reset-password', null, {
      method: 'POST',
      body: JSON.stringify({ email, otp, newPassword }),
    }),

  listUsers: (token: string) => request<UserDto[]>('/users', token),

  updateBank: (
    token: string,
    userId: string,
    bank: { bankBin: string; bankShortName: string; bankAccountNo: string; bankAccountName?: string }
  ) =>
    request<UserDto>(`/users/${userId}/bank`, token, {
      method: 'PUT',
      body: JSON.stringify(bank),
    }),

  updateProfile: (
    token: string,
    userId: string,
    profile: { name: string; phoneNumber?: string; bio?: string; avatarUrl?: string }
  ) =>
    request<UserDto>(`/users/${userId}/profile`, token, {
      method: 'PUT',
      body: JSON.stringify(profile),
    }),

  listGroups: (token: string) => request<GroupDto[]>('/groups', token),

  createGroup: (token: string, payload: { name: string; emoji?: string; creatorUserId?: string; creatorName?: string }) =>
    request<GroupDto>('/groups', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateGroup: (token: string, groupId: string, payload: { name: string; emoji?: string }) =>
    request<GroupDto>(`/groups/${groupId}`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteGroup: (token: string, groupId: string) =>
    request<void>(`/groups/${groupId}`, token, {
      method: 'DELETE',
    }),

  listMembers: (token: string, groupId: string) =>
    request<GroupMemberDto[]>(`/groups/${groupId}/members`, token),

  addMember: (token: string, groupId: string, payload: { displayName: string; userId?: string; email?: string }) =>
    request<GroupMemberDto>(`/groups/${groupId}/members`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMemberRole: (token: string, groupId: string, memberId: string, role: 'ADMIN' | 'MEMBER') =>
    request<GroupMemberDto>(`/groups/${groupId}/members/${memberId}/role`, token, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),

  removeMember: (token: string, groupId: string, memberId: string) =>
    request<void>(`/groups/${groupId}/members/${memberId}`, token, {
      method: 'DELETE',
    }),

  listExpenses: (token: string, groupId: string) =>
    request<ExpenseDto[]>(`/groups/${groupId}/expenses`, token),

  getExpenseDetail: (token: string, groupId: string, expenseId: string) =>
    request<ExpenseDetailDto>(`/groups/${groupId}/expenses/${expenseId}`, token),

  updateExpensePhotos: (
    token: string,
    groupId: string,
    expenseId: string,
    payload: { receiptUrl?: string; photoUrls?: string[] }
  ) =>
    request<ExpenseDetailDto>(`/groups/${groupId}/expenses/${expenseId}/photos`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateExpenseInfo: (
    token: string,
    groupId: string,
    expenseId: string,
    payload: { title?: string; location?: string; note?: string }
  ) =>
    request<ExpenseDetailDto>(`/groups/${groupId}/expenses/${expenseId}`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createExpense: (token: string, groupId: string, payload: Record<string, unknown>) =>
    request<ExpenseDto>(`/groups/${groupId}/expenses`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSimplifiedDebts: (token: string, groupId: string) =>
    request<SimplifiedDebtDto[]>(`/groups/${groupId}/simplified-debts`, token),

  createSettlement: (
    token: string,
    groupId: string,
    payload: { fromMemberId: string; toMemberId: string; amount: number; autoConfirm: boolean }
  ) =>
    request(`/groups/${groupId}/settlements`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveWheelSpin: (
    token: string,
    groupId: string,
    payload: { winnerMemberId: string; mode: 'FULL' | 'HALF' | 'FREE'; amount?: number }
  ) =>
    request(`/groups/${groupId}/wheel`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  sendWheelInvite: (
    token: string,
    groupId: string,
    payload: { hostName: string; hostAvatarUrl?: string }
  ) =>
    request<{ id: string; message: string }>(`/groups/${groupId}/wheel/invite`, token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listNotifications: (token: string) =>
    request<NotificationItemDto[]>('/notifications', token),

  listGroupActivities: (token: string, groupId: string) =>
    request<ActivityLogDto[]>(`/groups/${groupId}/activities`, token),

  scanReceipt: (token: string, base64Image: string, mimeType = 'image/jpeg') =>
    request<ScannedReceiptDto>('/ai/scan-receipt', token, {
      method: 'POST',
      body: JSON.stringify({ base64Image, mimeType }),
    }),

  lookupBankAccount: (token: string | null, bin: string, accountNumber: string) =>
    request<BankLookupDto>('/banks/lookup', token, {
      method: 'POST',
      body: JSON.stringify({ bin, accountNumber }),
    }),
};
