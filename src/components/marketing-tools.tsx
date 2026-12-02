'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { requireSupabase } from '@/lib/supabase';
import { formatDate, titleCase } from '@/lib/types';

type Campaign = {
  id: string;
  title: string;
  description: string;
  target_audience: string;
  status: string;
  created_at: string;
};

export function MarketingTools({
  userId,
  onNotice,
  reload,
}: {
  userId: string;
  onNotice: (message: string) => void;
  reload: () => Promise<void>;
}) {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [newsletter, setNewsletter] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [audience, setAudience] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const db = requireSupabase();
    const [campaignResult, settingResult] = await Promise.all([
      db
        .from('marketing_campaigns')
        .select('id,title,description,target_audience,status,created_at')
        .order('created_at', { ascending: false })
        .limit(100),
      db.from('app_settings').select('value').eq('key', 'newsletter_url').maybeSingle(),
    ]);
    if (campaignResult.error) setError(campaignResult.error.message);
    else setCampaigns((campaignResult.data || []) as Campaign[]);
    if (settingResult.error) setError(settingResult.error.message);
    else setNewsletter(settingResult.data?.value || '');
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createCampaign(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const { error: insertError } = await requireSupabase()
        .from('marketing_campaigns')
        .insert({
          title: title.trim(),
          description: description.trim(),
          target_audience: audience.trim() || 'General',
          created_by: userId,
          status: 'draft',
        });
      if (insertError) throw insertError;
      setTitle('');
      setDescription('');
      setAudience('');
      await load();
      onNotice('Campaign draft created.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not create campaign.');
    } finally {
      setBusy(false);
    }
  }

  async function saveNewsletter(event: FormEvent) {
    event.preventDefault();
    try {
      const url = new URL(newsletter.trim());
      if (!['https:', 'http:'].includes(url.protocol))
        throw new Error('Use an HTTP or HTTPS link.');
      setBusy(true);
      const { error: saveError } = await requireSupabase().from('app_settings').upsert(
        {
          key: 'newsletter_url',
          value: url.toString(),
          updated_by: userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' },
      );
      if (saveError) throw saveError;
      await reload();
      onNotice('DSPatch link updated.');
    } catch (cause) {
      onNotice(cause instanceof Error ? cause.message : 'Could not update the link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="content-stack">
      {error && (
        <p className="form-message" role="alert">
          {error}
        </p>
      )}
      <div className="dashboard-grid">
        <Card>
          <CardContent className="panel-content">
            <p className="eyebrow">HISTORIAN & MARKETING</p>
            <h2>Create a campaign</h2>
            <p className="muted">Save a campaign draft for the chapter.</p>
            <form className="stack-form" onSubmit={createCampaign}>
              <label>
                Title
                <Input required value={title} onChange={(event) => setTitle(event.target.value)} />
              </label>
              <label>
                Description
                <textarea
                  required
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </label>
              <label>
                Target audience
                <Input
                  value={audience}
                  onChange={(event) => setAudience(event.target.value)}
                  placeholder="General"
                />
              </label>
              <Button disabled={busy}>{busy ? 'Saving…' : 'Create draft'}</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="panel-content">
            <p className="eyebrow">DSPATCH</p>
            <h2>Newsletter link</h2>
            <p className="muted">This link appears on the chapter overview.</p>
            <form className="stack-form" onSubmit={saveNewsletter}>
              <label>
                Issue URL
                <Input
                  type="url"
                  required
                  value={newsletter}
                  onChange={(event) => setNewsletter(event.target.value)}
                  placeholder="https://"
                />
              </label>
              <Button disabled={busy}>{busy ? 'Saving…' : 'Save link'}</Button>
            </form>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardContent className="panel-content">
          <p className="eyebrow">RECENT DRAFTS</p>
          <h2>Campaigns</h2>
          {campaigns.length ? (
            campaigns.map((campaign) => (
              <div className="review-row" key={campaign.id}>
                <div>
                  <strong>{campaign.title}</strong>
                  <p>{campaign.description}</p>
                  <small>
                    {campaign.target_audience} · {formatDate(campaign.created_at)}
                  </small>
                </div>
                <span>{titleCase(campaign.status)}</span>
              </div>
            ))
          ) : (
            <p className="muted">No campaigns have been created yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
