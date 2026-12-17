export interface PortalSection {
  section_key: string;
  title_mr: string;
  title_en: string;
  subtitle_mr?: string;
  subtitle_en?: string;
  body_mr: string;
  body_en: string;
  note_mr?: string;
  note_en?: string;
}

export interface NoticeItem {
  id: number;
  category_mr: string;
  category_en: string;
  title_mr: string;
  title_en: string;
  body_mr: string;
  body_en: string;
  is_pinned: boolean;
  is_active: boolean;
  published_at: string;
}

export interface FaqItem {
  id: number;
  question_mr: string;
  question_en: string;
  answer_mr: string;
  answer_en: string;
  sort_order: number;
  is_active?: boolean;
}

export interface GrItem {
  id: number;
  title_mr: string;
  title_en: string;
  gr_number: string | null;
  gr_date: string | null;
  description_mr: string | null;
  description_en: string | null;
  tag_mr: string;
  tag_en: string;
  pdf_filename: string | null;
  pdf_url: string | null;
  is_active?: boolean;
}

export interface PortalBundle {
  sections: Record<string, PortalSection>;
  pinnedNotices: NoticeItem[];
  notices: NoticeItem[];
  faqs: FaqItem[];
  governmentResolutions: GrItem[];
}

export interface AuthUser {
  id: number;
  mobile: string;
  studentCode: string | null;
  email: string | null;
  role: 'student' | 'admin';
  preferredLang: 'mr' | 'en';
  mustChangePassword: boolean;
  fullNameMr?: string | null;
  fullNameEn?: string | null;
}

export interface BankTransaction {
  id: number;
  student_id?: number;
  academic_year: string;
  installment_label_mr: string;
  installment_label_en: string;
  txn_type: string;
  sanctioned_paise: string | number;
  disbursed_paise: string | number;
  txn_date: string;
  utr_no: string;
  bank_name: string | null;
  account_masked: string | null;
  status: string;
  remarks_mr: string | null;
  remarks_en: string | null;
  student_code?: string;
  mobile?: string;
  full_name_mr?: string;
  full_name_en?: string;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers,
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) msg = json.error;
    } catch {
      // ignore non-json error bodies
    }
    throw new ApiError(res.status, msg);
  }

  return (await res.json()) as T;
}

export function formatInr(paise: string | number): string {
  const inr = Number(paise || 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(inr);
}
