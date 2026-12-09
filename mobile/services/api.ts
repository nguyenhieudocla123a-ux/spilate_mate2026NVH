import Constants from 'expo-constants';
import { Platform } from 'react-native';

function resolveApiBaseUrl(): string {
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const lanIp = hostUri.split(':')[0];
    if (lanIp) {
      return `http://${lanIp}:8080/api`;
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
  createdAt: string;
  paidByMember?: GroupMemberDto;
}

export interface ScannedReceiptDto {
  title: string;
  totalAmount: number;
  extraAmount: number;
  items: { name: string; price: number }[];
  demoMode: boolean;
}

async function request<T>(path: string, token: string | null, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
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

  updateBank: (
    token: string,
    userId: string,
    bank: { bankBin: string; bankShortName: string; bankAccountNo: string; bankAccountName?: string }
  ) =>
    request<UserDto>(`/users/${userId}/bank`, token, {
      method: 'PUT',
      body: JSON.stringify(bank),
    }),

  listGroups: (token: string) => request<GroupDto[]>('/groups', token),

  createGroup: (token: string, payload: { name: string; emoji?: string; creatorUserId?: string; creatorName?: string }) =>
    request<GroupDto>('/groups', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listMembers: (token: string, groupId: string) =>
    request<GroupMemberDto[]>(`/groups/${groupId}/members`, token),

  listExpenses: (token: string, groupId: string) =>
    request<ExpenseDto[]>(`/groups/${groupId}/expenses`, token),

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

  scanReceipt: (token: string, base64Image: string, mimeType = 'image/jpeg') =>
    request<ScannedReceiptDto>('/ai/scan-receipt', token, {
      method: 'POST',
      body: JSON.stringify({ base64Image, mimeType }),
    }),
};
