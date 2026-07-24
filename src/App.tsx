import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  LoaderCircle,
  LogOut,
  MapPin,
  ShieldCheck,
  X,
} from "lucide-react";

import { supabase } from "./supabase";

type Profile = {
  full_name: string | null;
  is_active: boolean | null;
  role: string;
};

type Case = {
  id: string;
  case_ref: string | null;
  title: string;
  case_type: string | null;
  status: string | null;
  health: string | null;
  opened_at: string | null;
  closed_at: string | null;
};

type Hearing = {
  id: string;
  title: string | null;
  starts_at: string | null;
  location: string | null;
  case_id: string | null;
};

type Document = {
  id: string;
  title: string | null;
  doc_type: string | null;
  case_id: string | null;
  file_path: string | null;
  current_version: number | null;
  can_download: boolean;
  shared_at: string;
};

type PortalData = {
  clientName: string | null;
  cases: Case[];
  hearings: Hearing[];
  documents: Document[];
};

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  on_hold: "On hold",
  closed: "Closed",
  archived: "Archived",
};

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function formatDate(value: string | null, options: Intl.DateTimeFormatOptions) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "—" : new Intl.DateTimeFormat("en-GB", options).format(date);
}

function formatShortDate(value: string | null) {
  return formatDate(value, { day: "numeric", month: "short", year: "numeric" });
}

function formatHearingDate(value: string | null) {
  return formatDate(value, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function startOfLocalDayIso(date = new Date()) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start.toISOString();
}

async function loadPortal(userId: string, profile: Profile): Promise<PortalData> {
  const { data: client, error: clientError } = await supabase
    .from("clients")
    .select("id, full_name")
    .eq("user_id", userId)
    .maybeSingle();
  if (clientError) throw clientError;

  const [casesResult, hearingsResult, sharesResult] = await Promise.all([
    supabase
      .from("cases")
      .select("id, case_ref, title, case_type, status, health, opened_at, closed_at")
      .order("opened_at", { ascending: false }),
    supabase
      .from("calendar_events")
      .select("id, title, starts_at, location, case_id")
      .eq("event_type", "hearing")
      .gte("starts_at", startOfLocalDayIso())
      .order("starts_at", { ascending: true })
      .limit(12),
    supabase
      .from("document_shares")
      .select("document_id, can_download, created_at")
      .eq("shared_with", userId)
      .order("created_at", { ascending: false }),
  ]);

  if (casesResult.error) throw casesResult.error;
  if (hearingsResult.error) throw hearingsResult.error;
  if (sharesResult.error) throw sharesResult.error;

  const shares = sharesResult.data ?? [];
  let documents: Document[] = [];
  if (shares.length) {
    const { data: rows, error } = await supabase
      .from("documents")
      .select("id, title, doc_type, case_id, file_path, current_version")
      .in("id", shares.map((share) => share.document_id));
    if (error) throw error;
    const shareByDocument = new Map(shares.map((share) => [share.document_id, share]));
    documents = (rows ?? []).map((document) => {
      const share = shareByDocument.get(document.id);
      return {
        ...document,
        can_download: Boolean(share?.can_download),
        shared_at: share?.created_at ?? "",
      };
    });
  }

  return {
    clientName: client?.full_name ?? profile.full_name,
    cases: (casesResult.data ?? []) as Case[],
    hearings: (hearingsResult.data ?? []) as Hearing[],
    documents,
  };
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const initialise = useCallback(async (currentSession: Session | null) => {
    setSession(currentSession);
    setData(null);
    setError(null);
    if (!currentSession) {
      setProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data: nextProfile, error: profileError } = await supabase
      .from("profiles")
      .select("full_name, is_active, role")
      .eq("id", currentSession.user.id)
      .maybeSingle();

    if (profileError) {
      setProfile(null);
      setError(profileError.message);
      setLoading(false);
      return;
    }

    const typedProfile = nextProfile as Profile | null;
    setProfile(typedProfile);
    if (!typedProfile?.is_active || typedProfile.role !== "client") {
      setLoading(false);
      return;
    }

    try {
      setData(await loadPortal(currentSession.user.id, typedProfile));
    } catch (loadError) {
      setError(errorMessage(loadError, "We could not load your portal."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data: authData }) => initialise(authData.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void initialise(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, [initialise]);

  if (loading) return <LoadingScreen />;
  if (!session) return <SignIn />;
  if (!profile?.is_active || profile.role !== "client") return <AccessDenied />;

  return (
    <PortalDashboard
      data={data}
      error={error}
      profile={profile}
      onRefresh={() => void initialise(session)}
    />
  );
}

function Brand({ variant = "header" }: { variant?: "header" | "login" }) {
  return (
    <div className={`brand brand--${variant}`} aria-label="Verdio Client Portal">
      <span className="brand__logo-crop">
        <img src="/verdio-black.png" alt="Verdio" className="brand__logo" />
      </span>
      <span className="brand__portal-label">Client Portal</span>
    </div>
  );
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInError) setError("We could not sign you in. Check your email and password and try again.");
    setSubmitting(false);
  }

  return (
    <main className="auth-page">
      <div className="auth-page__orb auth-page__orb--one" />
      <div className="auth-page__orb auth-page__orb--two" />
      <div className="auth-login-shell">
        <Brand variant="login" />
        <header className="auth-login-title">
          <h1>Client Portal</h1>
          <p>Secure access for clients</p>
        </header>
        <section className="auth-card">
          <form className="auth-form" onSubmit={submit}>
            <label>
              Email address
              <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@email.com" required />
            </label>
            <label>
              Password
              <input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" required />
            </label>
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            <button className="primary-button" disabled={submitting} type="submit">
              {submitting ? <LoaderCircle className="spin" size={18} /> : <ArrowRight size={18} />}
              {submitting ? "Signing in…" : "Sign In"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

function AccessDenied() {
  async function signOut() {
    await supabase.auth.signOut();
  }
  return (
    <main className="auth-page">
      <section className="auth-card access-card">
        <Brand />
        <ShieldCheck size={42} />
        <div className="auth-card__heading"><h1>Portal access required</h1><p>This account is not set up for the client portal. Please contact SAS Associates if you need help accessing your case.</p></div>
        <button type="button" className="secondary-button" onClick={() => void signOut()}>Sign out</button>
      </section>
    </main>
  );
}

function LoadingScreen() {
  return (
    <main className="portal-page loading-screen" aria-label="Loading client portal" role="status">
      <header className="portal-header"><Brand /></header>
      <span className="global-loading-bar" aria-hidden="true"><span /></span>
      <PortalSkeleton />
    </main>
  );
}

function PortalSkeleton() {
  return (
    <div className="portal-content portal-skeleton" aria-hidden="true">
      <section className="skeleton-hero">
        <div><span className="skeleton-block skeleton-block--eyebrow" /><span className="skeleton-block skeleton-block--title" /><span className="skeleton-block skeleton-block--subtitle" /></div>
        <span className="skeleton-block skeleton-block--button" />
      </section>
      <section className="stats-grid">
        {Array.from({ length: 3 }).map((_, index) => <div className="stat-card skeleton-card" key={index}><span className="skeleton-block skeleton-block--icon" /><div><span className="skeleton-block skeleton-block--value" /><span className="skeleton-block skeleton-block--stat-label" /></div></div>)}
      </section>
      <section className="dashboard-grid">
        <SkeletonPanel rows={4} />
        <SkeletonPanel rows={3} compact />
      </section>
      <section className="panel skeleton-panel skeleton-panel--documents">
        <SkeletonPanelHeader />
        <div className="skeleton-rows">{Array.from({ length: 3 }).map((_, index) => <SkeletonRow key={index} />)}</div>
      </section>
    </div>
  );
}

function SkeletonPanel({ rows, compact = false }: { rows: number; compact?: boolean }) {
  return <section className="panel skeleton-panel"><SkeletonPanelHeader /> <div className="skeleton-rows">{Array.from({ length: rows }).map((_, index) => <SkeletonRow compact={compact} key={index} />)}</div></section>;
}

function SkeletonPanelHeader() {
  return <div className="panel-title"><span className="skeleton-block skeleton-block--panel-icon" /><div><span className="skeleton-block skeleton-block--panel-title" /><span className="skeleton-block skeleton-block--panel-subtitle" /></div></div>;
}

function SkeletonRow({ compact = false }: { compact?: boolean }) {
  return <div className="skeleton-row"><span className="skeleton-block skeleton-block--row-icon" /><div className="skeleton-row__copy"><span className="skeleton-block skeleton-block--row-title" /><span className="skeleton-block skeleton-block--row-meta" /></div>{compact ? null : <span className="skeleton-block skeleton-block--pill" />}</div>;
}

function PortalDashboard({ data, error, profile, onRefresh }: { data: PortalData | null; error: string | null; profile: Profile; onRefresh: () => void }) {
  const [activeCase, setActiveCase] = useState<Case | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"view" | "download" | null>(null);
  const [documentError, setDocumentError] = useState<string | null>(null);
  const casesById = useMemo(() => new Map((data?.cases ?? []).map((caseRow) => [caseRow.id, caseRow])), [data?.cases]);

  async function resolveFilePath(sharedDocument: Document): Promise<string | null> {
    let filePath = sharedDocument.file_path;
    if (!filePath && sharedDocument.current_version !== null) {
      const { data: version, error: versionError } = await supabase
        .from("document_versions")
        .select("file_path")
        .eq("document_id", sharedDocument.id)
        .eq("version_number", sharedDocument.current_version)
        .maybeSingle();
      if (versionError) throw new Error(versionError.message);
      filePath = version?.file_path ?? null;
    }
    if (!filePath) {
      const { data: latest, error: latestError } = await supabase
        .from("document_versions")
        .select("file_path")
        .eq("document_id", sharedDocument.id)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestError) throw new Error(latestError.message);
      filePath = latest?.file_path ?? null;
    }
    return filePath;
  }

  async function viewDocument(sharedDocument: Document) {
    setBusyDocId(sharedDocument.id);
    setBusyAction("view");
    setDocumentError(null);
    try {
      const filePath = await resolveFilePath(sharedDocument);
      if (!filePath) {
        setDocumentError("This document does not yet have a viewable file.");
        return;
      }
      const { data: signed, error: signedError } = await supabase.storage
        .from("case-documents")
        .createSignedUrl(filePath, 120);
      if (signedError || !signed?.signedUrl) {
        setDocumentError(signedError?.message ?? "The document could not be opened.");
        return;
      }
      const opened = window.open(signed.signedUrl, "_blank", "noopener,noreferrer");
      if (!opened) {
        setDocumentError("Allow pop-ups to view documents in a new window.");
      }
    } catch (error) {
      setDocumentError(errorMessage(error, "The document could not be opened."));
    } finally {
      setBusyDocId(null);
      setBusyAction(null);
    }
  }

  async function download(sharedDocument: Document) {
    setBusyDocId(sharedDocument.id);
    setBusyAction("download");
    setDocumentError(null);
    try {
      const filePath = await resolveFilePath(sharedDocument);
      if (!filePath) {
        setDocumentError("This document does not yet have a downloadable file.");
        return;
      }
      const { data: file, error: fileError } = await supabase.storage
        .from("case-documents")
        .download(filePath);
      if (fileError || !file) {
        setDocumentError(fileError?.message ?? "The document could not be downloaded.");
        return;
      }
      const url = URL.createObjectURL(file);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = sharedDocument.title ?? "document";
      window.document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setDocumentError(errorMessage(error, "The document could not be downloaded."));
    } finally {
      setBusyDocId(null);
      setBusyAction(null);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  const firstName = (data?.clientName ?? profile.full_name ?? "there").trim().split(/\s+/)[0];
  const displayName = data?.clientName ?? profile.full_name ?? "Client";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((name) => name[0])
    .join("")
    .toUpperCase();

  return (
    <main className="portal-page">
      <header className="portal-header">
        <Brand />
        <div className="portal-header__right">
          <span className="client-avatar" aria-hidden="true">{initials}</span>
          <span className="client-name">{displayName}</span>
          <span className="header-divider" aria-hidden="true" />
          <button className="icon-button" type="button" aria-label="Sign out" title="Sign out" onClick={() => void signOut()}><LogOut size={17} /></button>
        </div>
      </header>
      <div className="portal-content">
        <section className="hero">
          <div><span className="eyebrow">Client dashboard</span><h1>Good to see you, {firstName}.</h1><p>Here’s the latest on your legal matters.</p></div>
          <button className="refresh-button" onClick={onRefresh}>Refresh</button>
        </section>
        {error ? <div className="notice" role="alert"><span>Some information could not be loaded: {error}</span><button onClick={onRefresh}>Try again</button></div> : null}
        <section className="stats-grid" aria-label="Portal summary">
          <Stat icon={<BriefcaseBusiness size={20} />} label="Active matters" value={String((data?.cases ?? []).filter((caseRow) => caseRow.status === "open" || caseRow.status === "on_hold").length)} />
          <Stat icon={<CalendarDays size={20} />} label="Upcoming hearings" value={String(data?.hearings.length ?? 0)} />
          <Stat icon={<FileText size={20} />} label="Shared documents" value={String(data?.documents.length ?? 0)} />
        </section>
        <section className="dashboard-grid">
          <div className="panel panel--matters"><PanelTitle icon={<BriefcaseBusiness size={18} />} title="Your matters" subtitle="An overview of cases linked to your account." />
            {data?.cases.length ? <div className="case-list">{data.cases.map((caseRow) => <button type="button" className="case-row" key={caseRow.id} onClick={() => setActiveCase(caseRow)}><span className={`status-dot status-dot--${caseRow.health ?? "neutral"}`} /><span className="case-row__main"><small>{caseRow.case_ref ?? "Matter"}</small><strong>{caseRow.title}</strong><em>{caseRow.case_type ?? "Legal matter"}</em></span><span className="case-row__end"><span className="status-pill">{STATUS_LABELS[caseRow.status ?? ""] ?? caseRow.status ?? "Open"}</span><ChevronRight size={17} /></span></button>)}</div> : <Empty message="No matters have been linked to your account yet." />}
          </div>
          <div className="side-stack">
            <div className="panel"><PanelTitle icon={<CalendarDays size={18} />} title="Upcoming hearings" subtitle="Dates scheduled on your matters." />
              {data?.hearings.length ? <div className="hearing-list">{data.hearings.map((hearing) => <div className="hearing-row" key={hearing.id}><div className="hearing-row__date"><strong>{formatDate(hearing.starts_at, { day: "2-digit" })}</strong><span>{formatDate(hearing.starts_at, { month: "short" })}</span></div><div><strong>{hearing.title ?? "Hearing"}</strong><p>{formatHearingDate(hearing.starts_at)}</p>{hearing.location ? <p><MapPin size={12} /> {hearing.location}</p> : null}{casesById.get(hearing.case_id ?? "")?.case_ref ? <small>{casesById.get(hearing.case_id ?? "")?.case_ref}</small> : null}</div></div>)}</div> : <Empty message="There are no upcoming hearings." />}
            </div>
          </div>
        </section>
        <section className="panel documents-panel"><PanelTitle icon={<FileText size={18} />} title="Documents shared with you" subtitle="Only documents your legal team has specifically shared appear here." />
          {documentError ? <p className="form-error">{documentError}</p> : null}
          {data?.documents.length ? (
            <div className="document-list">
              {data.documents.map((documentRow) => {
                const isBusy = busyDocId === documentRow.id;
                return (
                  <div className="document-row" key={documentRow.id}>
                    <span className="document-icon"><FileText size={20} /></span>
                    <div className="document-row__main">
                      <strong>{documentRow.title ?? "Untitled document"}</strong>
                      <p>
                        {[
                          documentRow.doc_type,
                          casesById.get(documentRow.case_id ?? "")?.case_ref,
                          documentRow.shared_at ? `Shared ${formatShortDate(documentRow.shared_at)}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="document-actions">
                      <button
                        className="secondary-button document-action"
                        type="button"
                        onClick={() => void viewDocument(documentRow)}
                        disabled={isBusy}
                      >
                        {isBusy && busyAction === "view" ? (
                          <LoaderCircle className="spin" size={15} />
                        ) : (
                          <ExternalLink size={15} />
                        )}
                        {isBusy && busyAction === "view" ? "Opening" : "View"}
                      </button>
                      {documentRow.can_download ? (
                        <button
                          className="download-button"
                          type="button"
                          onClick={() => void download(documentRow)}
                          disabled={isBusy}
                        >
                          {isBusy && busyAction === "download" ? (
                            <LoaderCircle className="spin" size={15} />
                          ) : (
                            <Download size={15} />
                          )}
                          {isBusy && busyAction === "download" ? "Downloading" : "Download"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty message="Documents your legal team shares with you will appear here." />
          )}
        </section>
        <footer className="portal-footer"><ShieldCheck size={15} /> Your information is protected through secure, role-based access.</footer>
      </div>
      {activeCase ? <CaseDialog caseRow={activeCase} onClose={() => setActiveCase(null)} /> : null}
    </main>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div className="stat-card"><span>{icon}</span><div><strong>{value}</strong><p>{label}</p></div></div>;
}

function PanelTitle({ icon, title, subtitle }: { icon: ReactNode; title: string; subtitle: string }) {
  return <header className="panel-title"><span>{icon}</span><div><h2>{title}</h2><p>{subtitle}</p></div></header>;
}

function Empty({ message }: { message: string }) {
  return <div className="empty"><CheckCircle2 size={21} /><p>{message}</p></div>;
}

function CaseDialog({ caseRow, onClose }: { caseRow: Case; onClose: () => void }) {
  return <div className="dialog-backdrop" role="presentation" onMouseDown={onClose}><section className="case-dialog" role="dialog" aria-modal="true" aria-labelledby="case-title" onMouseDown={(event) => event.stopPropagation()}><button className="dialog-close" onClick={onClose} aria-label="Close"><X size={18} /></button><span className="eyebrow">{caseRow.case_ref ?? "Your matter"}</span><h2 id="case-title">{caseRow.title}</h2><p className="case-dialog__type">{caseRow.case_type ?? "Legal matter"}</p><dl><div><dt>Status</dt><dd>{STATUS_LABELS[caseRow.status ?? ""] ?? caseRow.status ?? "Open"}</dd></div><div><dt>Opened</dt><dd>{formatShortDate(caseRow.opened_at)}</dd></div>{caseRow.closed_at ? <div><dt>Closed</dt><dd>{formatShortDate(caseRow.closed_at)}</dd></div> : null}</dl><p className="case-dialog__note">For a detailed update or questions about your case, please contact your legal team directly.</p></section></div>;
}

export default App;
