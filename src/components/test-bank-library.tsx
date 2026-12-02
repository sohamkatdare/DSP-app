'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, ExternalLink, FileUp, RefreshCw, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { requireSupabase } from '@/lib/supabase';
import {
  normalizeTestBankSubmissions,
  testBankColumns,
  testBankDate,
  type TestBankSubmission,
} from '@/lib/test-bank';
import { titleCase } from '@/lib/types';

type Tab = 'approved' | 'mine';
type FileType = 'test' | 'notes' | 'materials';

export function TestBankLibrary({
  userId,
  onNotice,
}: {
  userId: string;
  onNotice: (message: string) => void;
}) {
  const [approved, setApproved] = useState<TestBankSubmission[]>([]);
  const [mine, setMine] = useState<TestBankSubmission[]>([]);
  const [tab, setTab] = useState<Tab>('approved');
  const [search, setSearch] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [classCode, setClassCode] = useState('');
  const [fileType, setFileType] = useState<FileType>('test');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const db = requireSupabase();
      const [approvedResult, mineResult] = await Promise.all([
        db
          .from('test_bank')
          .select(testBankColumns)
          .eq('status', 'approved')
          .order('uploaded_at', { ascending: false })
          .limit(500),
        db
          .from('test_bank')
          .select(testBankColumns)
          .eq('submitted_by', userId)
          .order('uploaded_at', { ascending: false })
          .limit(100),
      ]);
      if (approvedResult.error) throw approvedResult.error;
      if (mineResult.error) throw mineResult.error;
      setApproved(
        normalizeTestBankSubmissions(approvedResult.data).filter(
          (row) => row.status === 'approved',
        ),
      );
      setMine(normalizeTestBankSubmissions(mineResult.data));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the test bank.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const source = tab === 'approved' ? approved : mine;
    const term = search.trim().toLowerCase();
    return term
      ? source.filter((row) =>
          `${row.class_code} ${row.file_type} ${row.original_file_name || ''}`
            .toLowerCase()
            .includes(term),
        )
      : source;
  }, [approved, mine, search, tab]);

  async function openDocument(item: TestBankSubmission) {
    if (item.status !== 'approved' || !item.stored_file_name) return;
    const tabWindow = window.open('about:blank', '_blank');
    setOpeningId(item.id);
    try {
      const { data, error: linkError } = await requireSupabase()
        .storage.from('test-bank')
        .createSignedUrl(item.stored_file_name, 15 * 60);
      if (linkError) throw linkError;
      if (!data?.signedUrl) throw new Error('Could not create a file link.');
      if (tabWindow) tabWindow.location.href = data.signedUrl;
      else window.location.href = data.signedUrl;
    } catch (cause) {
      tabWindow?.close();
      onNotice(cause instanceof Error ? cause.message : 'Could not open the file.');
    } finally {
      setOpeningId(null);
    }
  }

  async function upload(event: FormEvent) {
    event.preventDefault();
    if (!file || !classCode.trim()) return;
    setUploading(true);
    const db = requireSupabase();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `submissions/${userId}/${crypto.randomUUID()}-${safeName}`;
    let uploaded = false;
    try {
      const { error: uploadError } = await db.storage.from('test-bank').upload(path, file, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });
      if (uploadError) throw uploadError;
      uploaded = true;
      const { error: insertError } = await db.from('test_bank').insert({
        submitted_by: userId,
        class_code: classCode.trim().toUpperCase(),
        file_type: fileType,
        original_file_name: file.name,
        stored_file_name: path,
      });
      if (insertError) throw insertError;
      setClassCode('');
      setFileType('test');
      setFile(null);
      setUploadOpen(false);
      setTab('mine');
      await load();
      onNotice('Submission uploaded for officer review.');
    } catch (cause) {
      if (uploaded) {
        try {
          await db.storage.from('test-bank').remove([path]);
        } catch {
          // Keep the original submission error visible if cleanup also fails.
        }
      }
      onNotice(cause instanceof Error ? cause.message : 'Could not upload the submission.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="content-stack">
      <Card>
        <CardContent className="panel-content">
          <div className="test-bank-heading test-bank-toolbar">
            <div className="test-bank-heading-actions">
              <Button variant="outline" onClick={() => void load()} disabled={loading}>
                <RefreshCw size={16} /> Refresh
              </Button>
              <Button onClick={() => setUploadOpen(true)}>
                <FileUp size={16} /> Submit material
              </Button>
            </div>
          </div>
          <div className="member-tabs" role="tablist" aria-label="Test bank views">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'approved'}
              className={tab === 'approved' ? 'active' : ''}
              onClick={() => setTab('approved')}
            >
              Approved library <span>{approved.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'mine'}
              className={tab === 'mine' ? 'active' : ''}
              onClick={() => setTab('mine')}
            >
              My submissions <span>{mine.length}</span>
            </button>
          </div>
          <div className="search-box test-bank-search">
            <Search size={18} />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search class code, type, or file name"
              aria-label="Search test bank"
            />
          </div>
          {error && (
            <p className="form-message" role="alert">
              {error}
            </p>
          )}
          {loading ? (
            <p className="muted test-bank-empty">Loading materials…</p>
          ) : visible.length ? (
            <div className="test-bank-list" role="tabpanel">
              {visible.map((item) => (
                <div className="test-bank-row" key={item.id}>
                  <BookOpen size={20} aria-hidden="true" />
                  <span className="test-bank-row-details">
                    <strong>
                      {item.class_code} · {titleCase(item.file_type)}
                    </strong>
                    <small>
                      {item.original_file_name || 'Document'} · {testBankDate(item.uploaded_at)}
                    </small>
                  </span>
                  {tab === 'mine' && (
                    <Badge className={`status ${item.status}`}>{titleCase(item.status)}</Badge>
                  )}
                  {item.status === 'approved' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!item.stored_file_name || openingId === item.id}
                      onClick={() => void openDocument(item)}
                    >
                      <ExternalLink size={15} /> {openingId === item.id ? 'Opening…' : 'Open file'}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="muted test-bank-empty">
              {search.trim()
                ? 'No materials match your search.'
                : tab === 'approved'
                  ? 'No approved materials are available yet.'
                  : 'You have not submitted any materials yet.'}
            </p>
          )}
          {tab === 'mine' && (
            <p className="muted test-bank-guidance">
              Scholarship officers review new submissions. Approved materials appear in the shared
              library and earn a scholarship point.
            </p>
          )}
        </CardContent>
      </Card>
      <Dialog open={uploadOpen} onOpenChange={(open) => !uploading && setUploadOpen(open)}>
        <DialogContent>
          <DialogTitle>Submit study material</DialogTitle>
          <DialogDescription>
            Share a test, notes, or materials for officer review. Remove personal information from
            your file before uploading.
          </DialogDescription>
          <form className="stack-form test-bank-upload-form" onSubmit={upload}>
            <label>
              Class code
              <Input
                required
                maxLength={20}
                value={classCode}
                onChange={(event) => setClassCode(event.target.value.toUpperCase())}
                placeholder="e.g. CMSC131"
              />
            </label>
            <label>
              File type
              <select
                value={fileType}
                onChange={(event) => setFileType(event.target.value as FileType)}
              >
                <option value="test">Test</option>
                <option value="notes">Notes</option>
                <option value="materials">Other materials</option>
              </select>
            </label>
            <label>
              File
              <Input
                type="file"
                required
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </label>
            <div className="form-actions">
              <Button
                type="button"
                variant="outline"
                disabled={uploading}
                onClick={() => setUploadOpen(false)}
              >
                Cancel
              </Button>
              <Button disabled={uploading || !file || !classCode.trim()}>
                {uploading ? 'Uploading…' : 'Submit for review'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
