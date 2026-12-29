import React, { useEffect, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import {
  DEFAULT_PLATFORM_SETTINGS,
  usePlatformSettings,
} from '../../context/PlatformSettingsContext';
import {
  Megaphone,
  Smartphone,
  Mail,
  ShieldAlert,
  Save,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

const SiteSettings = () => {
  const { settings, loading } = usePlatformSettings();
  const [form, setForm] = useState(DEFAULT_PLATFORM_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  useEffect(() => {
    setForm({
      announcementText: settings.announcementText,
      announcementActive: settings.announcementActive,
      bkashNumber: settings.bkashNumber,
      supportEmail: settings.supportEmail,
      supportPhone: settings.supportPhone,
      maintenanceMode: settings.maintenanceMode,
    });
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedBkash = form.bkashNumber.trim();
    if (cleanedBkash.length < 8) {
      setFeedback({ type: 'error', message: 'Please enter a valid bKash number.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await setDoc(
        doc(db, 'platformSettings', 'general'),
        {
          announcementText: form.announcementText.trim(),
          announcementActive: Boolean(form.announcementActive),
          bkashNumber: cleanedBkash,
          supportEmail: form.supportEmail.trim(),
          supportPhone: form.supportPhone.trim(),
          maintenanceMode: Boolean(form.maintenanceMode),
          updatedAt: Date.now(),
        },
        { merge: true }
      );
      setFeedback({
        type: 'success',
        message: 'Site settings saved and updated live.',
      });
    } catch (err) {
      console.error('Error saving settings:', err);
      setFeedback({
        type: 'error',
        message: 'Failed to save settings. Please verify your permissions.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-xs font-semibold text-[#0D9488] uppercase tracking-wider mb-1">
          Super Admin Control
        </p>
        <h2 className="text-2xl font-bold text-[#0F172A]">Site Settings</h2>
        <p className="text-sm text-slate-500 mt-1">
          Update the announcement banner, bKash payment number, support details, and maintenance mode live.
        </p>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium border ${
            feedback.type === 'success'
              ? 'bg-[#F0FDFA] text-[#0F766E] border-[#CCFBF1]'
              : 'bg-red-50 text-red-700 border-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          {feedback.message}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Announcement Banner */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] text-[#0D9488] flex items-center justify-center">
                <Megaphone className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">Top Announcement Banner</h3>
                <p className="text-xs text-slate-500">Display an important notice across the top of the website</p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={form.announcementActive}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, announcementActive: e.target.checked }))
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:bg-[#0D9488] transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
            </label>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Announcement Text</label>
            <textarea
              rows={2}
              maxLength={500}
              value={form.announcementText}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, announcementText: e.target.value }))
              }
              placeholder="e.g. New BJS Model Test Series is now live! Join a premium test today."
              className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0D9488] outline-none"
            />
          </div>
        </section>

        {/* Payment & Support */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-pink-50 text-[#E2136E] flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">bKash Payment & Support Info</h3>
              <p className="text-xs text-slate-500">
                Updates the bKash number on the payment page and contact details in the footer automatically
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Official bKash Personal Number
              </label>
              <input
                type="text"
                required
                value={form.bkashNumber}
                onChange={(e) => setForm((prev) => ({ ...prev, bkashNumber: e.target.value }))}
                placeholder="01916287868"
                className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm font-semibold tabular-nums focus:ring-2 focus:ring-[#0D9488] outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> Support Email
              </label>
              <input
                type="email"
                value={form.supportEmail}
                onChange={(e) => setForm((prev) => ({ ...prev, supportEmail: e.target.value }))}
                placeholder="support@example.com"
                className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0D9488] outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" /> Support Phone Number
              </label>
              <input
                type="text"
                value={form.supportPhone}
                onChange={(e) => setForm((prev) => ({ ...prev, supportPhone: e.target.value }))}
                placeholder="01916287868"
                className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm tabular-nums focus:ring-2 focus:ring-[#0D9488] outline-none"
              />
            </div>
          </div>
        </section>

        {/* Maintenance Mode */}
        <section
          className={`rounded-2xl border p-6 transition-colors ${
            form.maintenanceMode
              ? 'bg-amber-50 border-amber-300'
              : 'bg-white border-slate-200'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  form.maintenanceMode
                    ? 'bg-amber-200 text-amber-900'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#0F172A]">Maintenance Mode</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  When enabled, regular visitors see a maintenance screen. Admins can still sign in normally.
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={form.maintenanceMode}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, maintenanceMode: e.target.checked }))
                }
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 rounded-full peer peer-checked:bg-amber-600 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
            </label>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#0D9488] hover:bg-[#0F766E] text-white px-6 py-3 rounded-xl text-sm font-semibold transition-colors disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default SiteSettings;
