"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Paste = {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  expiresAt: number | null;
  maxViews: number;
  views: number;
};

type RecentPaste = {
  id: string;
  title: string;
  createdAt: number;
  views: number;
};

const RECENT_KEY = "pastebin-lite-recent-v2";

function readRecent(): RecentPaste[] {
  try {
    const value = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleString();
}

export default function Home() {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [expiry, setExpiry] = useState("never");
  const [maxViews, setMaxViews] = useState("0");
  const [pastes, setPastes] = useState<RecentPaste[]>([]);
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState<"success" | "error">("success");
  const [shareUrl, setShareUrl] = useState("");
  const [activePaste, setActivePaste] = useState<Paste | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(() => {
    setPastes(readRecent());
  }, []);

  useEffect(() => {
    refresh();
    const openFromHash = async () => {
      const match = window.location.hash.match(/^#paste=([a-zA-Z0-9]+)/);
      if (!match) {
        setActivePaste(null);
        return;
      }
      setLoading(true);
      setNotice("");
      try {
        const response = await fetch(`/api/pastes/${encodeURIComponent(match[1])}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "This paste is unavailable, expired, or has reached its view limit.");
        setActivePaste(data.paste as Paste);
        setPastes((current) => current.map((item) => item.id === match[1] ? { ...item, views: data.paste.views } : item));
      } catch (error) {
        setActivePaste(null);
        setNotice(error instanceof Error ? error.message : "Unable to open this paste.");
        setNoticeType("error");
      } finally {
        setLoading(false);
      }
    };
    void openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, [refresh]);

  const recentPastes = useMemo(() => [...pastes].reverse().slice(0, 8), [pastes]);

  function showNotice(message: string, type: "success" | "error" = "success") {
    setNotice(message);
    setNoticeType(type);
  }

  async function createPaste(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!content.trim()) {
      showNotice("Please enter some content before creating a paste.", "error");
      return;
    }
    setLoading(true);
    setShareUrl("");
    try {
      const response = await fetch("/api/pastes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, expiry, maxViews: Number(maxViews) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not create the paste.");
      const paste = data.paste;
      const recent: RecentPaste = {
        id: paste.id,
        title: paste.title,
        createdAt: new Date(paste.created_at).getTime(),
        views: 0,
      };
      const next = [...readRecent().filter((item) => item.id !== recent.id), recent].slice(-30);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      setPastes(next);
      const url = `${window.location.origin}${window.location.pathname}#paste=${paste.id}`;
      setShareUrl(url);
      showNotice("Your paste has been saved. Anyone with the link can open it.");
    } catch (error) {
      showNotice(error instanceof Error ? error.message : "Unable to create paste.", "error");
    } finally {
      setLoading(false);
    }
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      showNotice(`${label} copied to clipboard.`);
    } catch {
      showNotice("Clipboard access is unavailable. Please copy the text manually.", "error");
    }
  }

  function openPaste(paste: RecentPaste) {
    window.location.hash = `paste=${paste.id}`;
  }

  function newPaste() {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    setActivePaste(null);
    setShareUrl("");
    setNotice("");
  }

  function clearRecent() {
    if (!window.confirm("Clear the recent-pastes list on this browser? This will not delete pastes from the server.")) return;
    localStorage.removeItem(RECENT_KEY);
    setPastes([]);
    showNotice("Recent-pastes list cleared. Existing shared links remain available.");
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); newPaste(); }}>
          <span className="brand-mark">P</span>
          <span className="brand-name">pastebin<span>.lite</span><small>Simple text sharing</small></span>
        </a>
        <div className="top-actions">
          <span className="top-chip">No account required</span>
          <button className="button button-secondary" type="button" onClick={newPaste}>＋ New paste</button>
        </div>
      </header>

      <section className="hero">
        <span className="eyebrow">SHARE TEXT. KEEP IT SIMPLE.</span>
        <h1>Your words, one link away.</h1>
        <p>Create a paste for code, notes, logs or plain text. Set an expiry and optional view limit, then share the link.</p>
      </section>

      {notice && <div className={`notice notice-${noticeType}`} role="status">{notice}</div>}
      {loading && <div className="notice" role="status">Please wait…</div>}

      {activePaste ? (
        <section className="panel paste-view">
          <div className="view-heading">
            <div><span className="section-kicker">SHARED PASTE</span><h2>{activePaste.title}</h2><p>Created {formatDate(activePaste.createdAt)} · {activePaste.views} view(s)</p></div>
            <div className="button-row">
              <button className="button button-secondary" onClick={() => copyText(activePaste.content, "Paste content")} type="button">Copy text</button>
              <button className="button button-primary" onClick={newPaste} type="button">＋ Create paste</button>
            </div>
          </div>
          <pre className="paste-output">{activePaste.content}</pre>
        </section>
      ) : (
        <div className="content-grid">
          <section className="panel editor-panel">
            <div className="panel-heading"><div><span className="section-kicker">PASTE EDITOR</span><h2>Create a new paste</h2><p>Add your content and choose how long it should be available.</p></div><span className="editor-badge">NEW PASTE</span></div>
            <form onSubmit={createPaste}>
              <label className="field-label" htmlFor="paste-title">Title <span>(optional)</span></label>
              <input id="paste-title" className="text-input" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} placeholder="e.g. Nginx configuration" />
              <div className="label-line"><label className="field-label" htmlFor="paste-content">Your content</label><span className="field-hint">Plain text or code</span></div>
              <textarea id="paste-content" className="code-input" value={content} onChange={(event) => setContent(event.target.value)} maxLength={200000} required placeholder="Paste or type your text here..." spellCheck={false} />
              <div className="editor-foot"><span>{content.length.toLocaleString()} characters</span><span>Maximum 200,000 characters</span></div>
              <div className="option-grid">
                <div><label className="field-label" htmlFor="expiry">Expiration</label><select id="expiry" className="text-input" value={expiry} onChange={(event) => setExpiry(event.target.value)}><option value="never">Never</option><option value="10m">10 minutes</option><option value="1h">1 hour</option><option value="1d">1 day</option><option value="7d">7 days</option><option value="30d">30 days</option></select></div>
                <div><label className="field-label" htmlFor="views">Maximum views</label><select id="views" className="text-input" value={maxViews} onChange={(event) => setMaxViews(event.target.value)}><option value="0">Unlimited</option><option value="1">1 view</option><option value="5">5 views</option><option value="10">10 views</option><option value="25">25 views</option><option value="100">100 views</option></select></div>
              </div>
              <div className="form-actions"><button className="button button-primary" type="submit" disabled={loading}>{loading ? "Saving…" : <>Create paste <span>↗</span></>}</button><button className="button button-quiet" type="button" onClick={() => { setTitle(""); setContent(""); setExpiry("never"); setMaxViews("0"); setShareUrl(""); }}>Clear</button><span className="storage-note">Pastes are stored securely in the database</span></div>
            </form>
            {shareUrl && <div className="share-result"><div className="share-title"><span className="success-dot" /> Paste created successfully</div><div className="share-controls"><input className="text-input" value={shareUrl} readOnly aria-label="Share link" /><button className="button button-secondary" type="button" onClick={() => copyText(shareUrl, "Share link")}>Copy link</button></div><p>This link can be opened from another device or browser until it expires or reaches its view limit.</p></div>}
          </section>

          <aside className="sidebar">
            <section className="panel feature-panel"><h3>Made for quick sharing</h3>
              <div className="feature-row"><span className="feature-icon">⌘</span><div><b>Any text or code</b><p>Share snippets, notes, logs and configuration files.</p></div></div>
              <div className="feature-row"><span className="feature-icon">◷</span><div><b>Expiry controls</b><p>Choose when a paste should automatically expire.</p></div></div>
              <div className="feature-row"><span className="feature-icon">#</span><div><b>View limits</b><p>Optionally limit how many times a paste can be opened.</p></div></div>
              <div className="feature-row"><span className="feature-icon">↗</span><div><b>Cross-device links</b><p>Open your shared paste from any device with the link.</p></div></div>
            </section>
            <section className="panel recent-panel"><div className="recent-heading"><h3>Recent pastes</h3><button type="button" className="text-button" onClick={clearRecent}>Clear list</button></div>
              {recentPastes.length === 0 ? <p className="empty-state">Pastes created on this browser will appear here.</p> : <div className="recent-list">{recentPastes.map((paste) => <div className="recent-item" key={paste.id}><div className="recent-copy"><b>{paste.title || "Untitled paste"}</b><span>{new Date(paste.createdAt).toLocaleDateString()} · {paste.views} views</span></div><button type="button" onClick={() => openPaste(paste)}>Open</button></div>)}</div>}
            </section>
          </aside>
        </div>
      )}
      <footer className="app-footer">Pastebin Lite <span>·</span> Lightweight text sharing</footer>
    </main>
  );
}
