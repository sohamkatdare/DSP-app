import { formatDate } from '@/lib/types';

export type TestBankSubmission = {
  id: string;
  class_code: string;
  file_type: string;
  original_file_name: string | null;
  stored_file_name: string | null;
  uploaded_at: string;
  submitted_by: string;
  status: 'pending' | 'approved' | 'rejected';
};

type RawTestBankSubmission = Omit<
  TestBankSubmission,
  'class_code' | 'file_type' | 'uploaded_at' | 'submitted_by' | 'status'
> & {
  class_code: string | null;
  file_type: string | null;
  uploaded_at: string | null;
  submitted_by: string | null;
  status: string | null;
};

export const testBankColumns =
  'id,class_code,file_type,original_file_name,stored_file_name,uploaded_at,submitted_by,status';

export function normalizeTestBankSubmission(row: RawTestBankSubmission): TestBankSubmission {
  return {
    ...row,
    class_code: row.class_code?.trim() || 'Class not specified',
    file_type: row.file_type?.trim() || 'materials',
    uploaded_at: row.uploaded_at || '',
    submitted_by: row.submitted_by || '',
    status: row.status === 'approved' || row.status === 'rejected' ? row.status : 'pending',
  };
}

export function normalizeTestBankSubmissions(data: unknown): TestBankSubmission[] {
  return ((data || []) as RawTestBankSubmission[]).map(normalizeTestBankSubmission);
}

export function testBankDate(value: string) {
  return value && !Number.isNaN(Date.parse(value)) ? formatDate(value) : 'Date unavailable';
}
