import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Bell, Bookmark, CalendarDays, Compass, Flag, Globe2, Home, Image,
  Menu, MessageCircle, MoreHorizontal, Search, Send, Settings, Shield,
  Smile, Store, ThumbsUp, Share2, Users, Video, UserRound, X, LogIn
} from "lucide-react";
import { createClient, type User } from "@supabase/supabase-js";

const supabase = createClient(
  "https://qkmljuuusfjowexvybvy.supabase.co",
  "sb_publishable_Wi6gltM_xFm1m4Dlgq727Q_83Rn58y2"
);

type Section = "Home" | "Friends" | "Messages" | "Notifications" | "Groups" | "Pages" | "Events" | "Saved" | "Live" | "Marketplace" | "Profile" | "Settings";
type Post = {
  id: string;
  author_id: string;
  body: string;
  media_url: string | null;
  post_visibility: string;
  created_at: string;
  comments_enabled: boolean;
  name: string;
  avatar_url: string | null;
  likes: number;
  comments: number;
  liked: boolean;
};
type Comment = { id: string; author_id: string; body: string; created_at: string; name: string };

const nav: { name: Section; icon: typeof Home; color: string }[] = [
  { name: "Home", icon: Home, color: "#2878f0" },
  { name: "Friends", icon: Users, color: "#16a085" },
  { name: "Messages", icon: MessageCircle, color: "#1688e8" },
  { name: "Notifications", icon: Bell, color: "#e75a72" },
  { name: "Groups", icon: Users, color: "#805ad5" },
  { name: "Pages", icon: Flag, color: "#e49b28" },
  { name: "Events", icon: CalendarDays, color: "#e45b78" },
  { name: "Saved", icon: Bookmark, color: "#268aab" },
  { name: "Live", icon: Video, color: "#e14d66" },
  { name: "Marketplace", icon: Store, color: "#179b83" },
  { name: "Profile", icon: UserRound, color: "#536dfe" },
  { name: "Settings", icon: Settings, color: "#65758b" }
];

function timeAgo(value: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return Math.floor(seconds / 60) + " min ago";
  if (seconds < 86400) return Math.floor(seconds / 3600) + " hours ago";
  return Math.floor(seconds / 86400) + " days ago";
}

export default function App() {
  const [section, setSection] = useState<Section>("Home");
  const [posts, setPosts] = useState<Post[]>([]);
  const [draft, setDraft] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState("Guest");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [commentsFor, setCommentsFor] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentsLoading, setCommentsLoading] = useState(false);

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };

  const refreshFeed = useCallback(async (viewerId: string | null) => {
    setLoading(true);
    const { data, error } = await supabase
      .from("tc_social_posts")
      .select("id,author_id,body,media_url,post_visibility,created_at,comments_enabled")
      .is("group_id", null)
      .order("created_at", { ascending: false })
      .limit(40);
    if (error) {
      notify("Feed could not load: " + error.message);
      setPosts([]);
      setLoading(false);
      return;
    }
    const rows = data ?? [];
    const ids = [...new Set(rows.map((p: any) => p.author_id))];
    const postIds = rows.map((p: any) => p.id);
    const [{ data: profiles }, { data: reactions }, { data: commentRows }] = await Promise.all([
      ids.length ? supabase.from("tc_chat_profiles").select("user_id,display_name,avatar_url").in("user_id", ids) : Promise.resolve({ data: [] as any[] }),
      postIds.length ? supabase.from("tc_social_post_reactions").select("post_id,user_id,reaction").in("post_id", postIds).eq("reaction", "like") : Promise.resolve({ data: [] as any[] }),
      postIds.length ? supabase.from("tc_social_post_comments").select("post_id").in("post_id", postIds) : Promise.resolve({ data: [] as any[] })
    ]);
    const profileMap = new Map((profiles ?? []).map((p: any) => [p.user_id, p]));
    const likeCounts = new Map<string, number>();
    const likedIds = new Set<string>();
    (reactions ?? []).forEach((r: any) => {
      likeCounts.set(r.post_id, (likeCounts.get(r.post_id) ?? 0) + 1);
      if (viewerId && r.user_id === viewerId) likedIds.add(r.post_id);
    });
    const commentCounts = new Map<string, number>();
    (commentRows ?? []).forEach((c: any) => commentCounts.set(c.post_id, (commentCounts.get(c.post_id) ?? 0) + 1));
    setPosts(rows.map((p: any) => {
      const profile = profileMap.get(p.author_id);
      return {
        ...p,
        name: profile?.display_name || "TC NOVA Member",
        avatar_url: profile?.avatar_url ?? null,
        likes: likeCounts.get(p.id) ?? 0,
        comments: commentCounts.get(p.id) ?? 0,
        liked: likedIds.has(p.id)
      };
    }));
    setLoading(false);
  }, []);

  const loadComments = useCallback(async (post: Post) => {
    setCommentsFor(post);
    setCommentsLoading(true);
    const { data, error } = await supabase
      .from("tc_social_post_comments")
      .select("id,author_id,body,created_at")
      .eq("post_id", post.id)
      .order("created_at", { ascending: true });
    if (error) {
      notify("Comments could not load: " + error.message);
      setComments([]);
      setCommentsLoading(false);
      return;
    }
    const rows = data ?? [];
    const ids = [...new Set(rows.map((c: any) => c.author_id))];
    const { data: profiles } = ids.length
      ? await supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id", ids)
      : { data: [] as any[] };
    const names = new Map((profiles ?? []).map((p: any) => [p.user_id, p.display_name]));
    setComments(rows.map((c: any) => ({ ...c, name: names.get(c.author_id) || "TC NOVA Member" })));
    setCommentsLoading(false);
  }, []);

  useEffect(() => {
    let alive = true;
    const init = async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      const activeUser = data.session?.user ?? null;
      setUser(activeUser);
      if (activeUser) {
        const { data: profile } = await supabase.from("tc_chat_profiles").select("display_name").eq("user_id", activeUser.id).maybeSingle();
        if (alive) setDisplayName(profile?.display_name || "TC NOVA Member");
      }
      await refreshFeed(activeUser?.id ?? null);
    };
    void init();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const activeUser = session?.user ?? null;
      setUser(activeUser);
      if (activeUser) {
        window.setTimeout(async () => {
          const { data: profile } = await supabase.from("tc_chat_profiles").select("display_name").eq("user_id", activeUser.id).maybeSingle();
          if (alive) setDisplayName(profile?.display_name || "TC NOVA Member");
        }, 0);
      } else {
        setDisplayName("Guest");
      }
      window.setTimeout(() => { if (alive) void refreshFeed(activeUser?.id ?? null); }, 0);
    });
    return () => { alive = false; listener.subscription.unsubscribe(); };
  }, [refreshFeed]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? posts.filter(p => (p.body + " " + p.name).toLowerCase().includes(q)) : posts;
  }, [posts, search]);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPassword });
    setBusy(false);
    if (error) notify("Sign in failed: " + error.message);
    else {
      setLoginOpen(false);
      setLoginPassword("");
      notify("Signed in with your existing Job Seeker account.");
    }
  };

  const publish = async () => {
    if (!user) { setLoginOpen(true); return; }
    if (!draft.trim() || busy) return;
    setBusy(true);
    const { error } = await supabase.from("tc_social_posts").insert({
      author_id: user.id,
      body: draft.trim(),
      post_visibility: "public",
      comments_enabled: true
    });
    setBusy(false);
    if (error) notify("Post was not published: " + error.message);
    else {
      setDraft("");
      notify("Your post is now published.");
      await refreshFeed(user.id);
    }
  };

  const toggleLike = async (post: Post) => {
    if (!user) { setLoginOpen(true); return; }
    if (busy) return;
    setBusy(true);
    const request = post.liked
      ? supabase.from("tc_social_post_reactions").delete().eq("post_id", post.id).eq("user_id", user.id).eq("reaction", "like")
      : supabase.from("tc_social_post_reactions").insert({ post_id: post.id, user_id: user.id, reaction: "like" });
    const { error } = await request;
    setBusy(false);
    if (error) notify("Like could not be saved: " + error.message);
    else await refreshFeed(user.id);
  };

  const publishComment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!commentsFor || !commentDraft.trim()) return;
    if (!user) { setLoginOpen(true); return; }
    setBusy(true);
    const { error } = await supabase.from("tc_social_post_comments").insert({
      post_id: commentsFor.id,
      author_id: user.id,
      body: commentDraft.trim()
    });
    setBusy(false);
    if (error) notify("Comment was not published: " + error.message);
    else {
      setCommentDraft("");
      await loadComments(commentsFor);
      await refreshFeed(user.id);
    }
  };

  const currentTitle = section === "Home" ? "Home Feed" : section;
  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => setSection("Home")}><span className="brand-mark">tc</span><span>TC <b>NOVA</b></span></button>
      <div className="searchbox"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search public posts"/></div>
      <nav className="topnav">
        {nav.slice(0, 5).filter(n => ["Home", "Friends", "Groups"].includes(n.name)).map(n => <button key={n.name} className={section === n.name ? "topnav-active" : ""} onClick={() => setSection(n.name)} title={n.name}><n.icon/></button>)}
      </nav>
      <div className="top-actions">
        <button className="round-action" onClick={() => setSection("Messages")} aria-label="Messages"><MessageCircle/></button>
        <button className="round-action alert" onClick={() => setSection("Notifications")} aria-label="Notifications"><Bell/></button>
        {user ? <button className="avatar small" onClick={() => setSection("Profile")}>{displayName.slice(0, 1).toUpperCase()}</button> : <button className="outline-btn" onClick={() => setLoginOpen(true)}><LogIn size={15}/> Sign in</button>}
      </div>
      <button className="mobile-menu" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Open menu"><Menu/></button>
    </header>

    <div className="layout">
      <aside className={mobileMenu ? "left-sidebar show" : "left-sidebar"}>
        <div className="profile-short"><div className="avatar">{displayName.slice(0, 1).toUpperCase()}</div><div><b>{displayName}</b><small>{user ? "Job Seeker account" : "Guest browsing"}</small></div></div>
        <div className="side-label">MENU</div>
        {nav.map(n => <button key={n.name} className={section === n.name ? "side-link selected" : "side-link"} onClick={() => { setSection(n.name); setMobileMenu(false); }}><span className="side-icon" style={{ background: n.color }}><n.icon size={17}/></span>{n.name}</button>)}
        <div className="sidebar-footer">TC NOVA · Community</div>
      </aside>

      <main className="main-content">
        <div className="page-heading"><div><span className="eyebrow">YOUR COMMUNITY</span><h1>{currentTitle}</h1></div><button className="outline-btn" onClick={() => setSearch("")}><Globe2 size={16}/> Clear search</button></div>
        {section === "Home" ? <>
          <section className="welcome-card"><div><span className="welcome-tag">WELCOME TO YOUR SPACE</span><h2>Connect. Share. Belong.</h2><p>Real community posts from TAMILAN CAREERS members.</p></div><div className="welcome-art"><div className="orb orb-one"/><div className="orb orb-two"/><Users size={54}/></div></section>
          <section className="stories-card"><div className="section-head"><h3>Stories</h3><button onClick={() => notify("Stories will be enabled after its secure data model is reviewed.")}>Coming next</button></div><div className="stories-row"><div className="story"><span className="story-art" style={{ background: "linear-gradient(145deg,#5b8cff,#a855f7)" }}>N</span><b>TC NOVA</b></div><div className="story"><span className="story-art" style={{ background: "linear-gradient(145deg,#36d1dc,#5b86e5)" }}>+</span><b>More soon</b></div></div></section>
          <section className="composer card">
            <div className="composer-top"><div className="avatar">{displayName.slice(0, 1).toUpperCase()}</div><button className="composer-input" onClick={() => user ? document.getElementById("post-input")?.focus() : setLoginOpen(true)}>{user ? "What's on your mind?" : "Sign in to share a post"}</button></div>
            <textarea id="post-input" value={draft} onChange={e => setDraft(e.target.value)} placeholder={user ? "Share something with your community..." : "Sign in with your Job Seeker account to post."} disabled={!user}/>
            <div className="composer-bottom"><button onClick={() => notify("Photo uploads are being added after storage access review.")}><Image color="#26a269"/> Photo</button><button onClick={() => setSection("Live")}><Video color="#e04f68"/> Live</button><button onClick={() => notify("Feeling tags are planned for the next feed update.")}><Smile color="#e5a32a"/> Feeling</button><button className="post-btn" onClick={publish} disabled={busy || !draft.trim()}><Send size={16}/> Post</button></div>
          </section>
          <div className="feed-tabs"><button className="active">Public feed</button><button onClick={() => notify("Following feed is the next integration stage.")}>Following</button><button onClick={() => refreshFeed(user?.id ?? null)}>Refresh</button></div>
          {loading ? <section className="section-placeholder card"><h2>Loading community posts…</h2></section> : filteredPosts.length === 0 ? <section className="section-placeholder card"><h2>No public posts yet</h2><p>New posts from the TC NOVA community will appear here.</p></section> : filteredPosts.map(post => <article className="post card" key={post.id}>
            <div className="post-head"><div className="avatar">{post.name.slice(0, 1).toUpperCase()}</div><div className="post-author"><b>{post.name}</b><small>{timeAgo(post.created_at)} · Public</small></div><button className="icon-plain" onClick={() => notify("Post options will be connected with report and hide controls next.")}><MoreHorizontal/></button></div>
            <p className="post-text">{post.body}</p>
            {post.media_url && <img className="post-image" src={post.media_url} alt="Community post media" loading="lazy"/>}
            <div className="post-stats"><span>💙 {post.likes} likes</span><span>{post.comments} comments</span></div>
            <div className="post-actions"><button className={post.liked ? "liked" : ""} onClick={() => toggleLike(post)}><ThumbsUp size={18}/> Like</button><button onClick={() => loadComments(post)}><MessageCircle size={18}/> Comment</button><button onClick={() => { void navigator.clipboard?.writeText(location.origin + location.pathname + "?post=" + post.id); notify("Post link copied."); }}><Share2 size={18}/> Share</button><button onClick={() => notify("Saved posts will be enabled after the saved-items table and policies are verified.")}><Bookmark size={18}/> Save</button></div>
          </article>)}
        </> : <section className="section-placeholder card"><div className="placeholder-icon"><Compass size={30}/></div><h2>{section}</h2><p>This area will be connected to its real TC NOVA feature and existing secure data model in the next implementation stage. No sample data or fake actions are shown here.</p><div className="quick-grid">{nav.filter(n => n.name !== section).slice(0, 6).map(n => <button key={n.name} onClick={() => setSection(n.name)}><n.icon size={19}/><span>{n.name}</span></button>)}</div></section>}
      </main>

      <aside className="right-sidebar">
        <section className="right-card"><div className="section-head"><h3>People you may know</h3><button onClick={() => setSection("Friends")}>See all</button></div><p className="muted">Connect with other Job Seekers through the Friends section.</p></section>
        <section className="right-card"><div className="section-head"><h3>Community</h3><Shield size={18}/></div><p className="muted">Browse public posts as a guest. Sign in to like, comment or publish.</p></section>
        <section className="right-card event-card"><div className="section-head"><h3>Upcoming features</h3><CalendarDays size={18}/></div><b>TC NOVA</b><p>Friends, messaging, groups and live rooms are being connected to existing services.</p><button className="event-btn" onClick={() => setSection("Groups")}>Explore groups</button></section>
        <div className="legal-links">Privacy · Terms · Help<br/>© 2026 TC NOVA</div>
      </aside>
    </div>

    {loginOpen && <div className="modal-backdrop" onClick={() => setLoginOpen(false)}><div className="modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setLoginOpen(false)} aria-label="Close"><X/></button><h3>Sign in to TC NOVA</h3><p>Use your existing TAMILAN CAREERS Job Seeker account. No new registration is required.</p><form onSubmit={signIn}><label>Email address</label><input type="email" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} autoComplete="username" required/><label>Password</label><input type="password" value={loginPassword} onChange={e => setLoginPassword(e.target.value)} autoComplete="current-password" required/><button className="post-btn" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button></form><p className="muted">New accounts are created only through the existing Job Seeker portal.</p></div></div>}

    {commentsFor && <div className="modal-backdrop" onClick={() => setCommentsFor(null)}><div className="modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setCommentsFor(null)}><X/></button><h3>Comments</h3><p className="muted">{commentsFor.body}</p><div className="comments-list">{commentsLoading ? <p>Loading comments…</p> : comments.length ? comments.map(c => <div className="comment-row" key={c.id}><b>{c.name}</b><p>{c.body}</p><small>{timeAgo(c.created_at)}</small></div>) : <p>No comments yet. Start the conversation.</p>}</div><form className="comment-input" onSubmit={publishComment}><input value={commentDraft} onChange={e => setCommentDraft(e.target.value)} placeholder={user ? "Write a comment…" : "Sign in to comment"} disabled={!user}/><button type="submit" disabled={busy || !commentDraft.trim()}><Send size={16}/></button></form></div></div>}
    {toast && <div className="toast">{toast}</div>}
    <nav className="mobile-bottom">{nav.slice(0, 5).map(n => <button key={n.name} className={section === n.name ? "active" : ""} onClick={() => setSection(n.name)}><n.icon size={20}/><small>{n.name}</small></button>)}</nav>
  </div>;
}
