import { useMemo, useState } from "react";
import {
  Bell, Bookmark, CalendarDays, Camera, ChevronDown, Compass, Flag,
  Gamepad2, Home, Image, Menu, MessageCircle, MoreHorizontal, Search,
  Send, Settings, Shield, Smile, Users, Video, ThumbsUp, Share2, Plus,
  X, Globe2, Store, UserRound, Clapperboard
} from "lucide-react";

type Section = "Home" | "Friends" | "Messages" | "Notifications" | "Groups" | "Pages" | "Events" | "Saved" | "Live" | "Marketplace" | "Profile" | "Settings";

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

const initialPosts = [
  { id: 1, name: "Kavin Raj", handle: "@kavinraj", time: "12 min ago", text: "வணக்கம் TC NOVA குடும்பமே! இன்று ஒரு புதிய தொடக்கம். உங்கள் எண்ணங்களையும் அனுபவங்களையும் பகிர்ந்து கொள்ளுங்கள் 💙", likes: 128, comments: 24, image: "https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=1200", liked: false },
  { id: 2, name: "Priya S", handle: "@priya_s", time: "1 hour ago", text: "Small moments, big memories. Happy to connect with everyone here! ✨", likes: 86, comments: 12, image: "", liked: false },
  { id: 3, name: "Arun Kumar", handle: "@arunk", time: "3 hours ago", text: "இந்த வார community meetup-க்கு யாரெல்லாம் வருகிறீர்கள்? நண்பர்களையும் அழைத்து வாருங்கள்.", likes: 53, comments: 9, image: "https://images.unsplash.com/photo-1528605248644-14dd04022da1?w=1200", liked: false }
];

const stories = [
  { name: "Your story", color: "linear-gradient(145deg,#5b8cff,#a855f7)", initial: "+" },
  { name: "Priya", color: "linear-gradient(145deg,#ff9966,#ff5e62)", initial: "P" },
  { name: "Kavin", color: "linear-gradient(145deg,#36d1dc,#5b86e5)", initial: "K" },
  { name: "Meena", color: "linear-gradient(145deg,#f7971e,#ffd200)", initial: "M" },
  { name: "Arun", color: "linear-gradient(145deg,#834d9b,#d04ed6)", initial: "A" }
];

export default function App() {
  const [section, setSection] = useState<Section>("Home");
  const [posts, setPosts] = useState(initialPosts);
  const [draft, setDraft] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [toast, setToast] = useState("");
  const [commentFor, setCommentFor] = useState<number | null>(null);
  const [saved, setSaved] = useState<number[]>([]);
  const [search, setSearch] = useState("");

  const currentTitle = useMemo(() => section === "Home" ? "Home Feed" : section, [section]);
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2200); };
  const publish = () => {
    if (!draft.trim()) return;
    setPosts([{ id: Date.now(), name: "You", handle: "@you", time: "Just now", text: draft.trim(), likes: 0, comments: 0, image: "", liked: false }, ...posts]);
    setDraft("");
    notify("Demo post added to your feed");
  };
  const toggleLike = (id: number) => setPosts(items => items.map(p => p.id === id ? { ...p, liked: !p.liked, likes: p.likes + (p.liked ? -1 : 1) } : p));
  const toggleSave = (id: number) => setSaved(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => setSection("Home")}><span className="brand-mark">tc</span><span>TC <b>NOVA</b></span></button>
      <div className="searchbox"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search TC NOVA"/></div>
      <nav className="topnav">
        {nav.slice(0, 5).filter(n => ["Home","Friends","Groups"].includes(n.name)).map(n => <button key={n.name} className={section === n.name ? "topnav-active" : ""} onClick={() => setSection(n.name)} title={n.name}><n.icon/></button>)}
      </nav>
      <div className="top-actions">
        <button className="round-action" onClick={() => setSection("Messages")}><MessageCircle/></button>
        <button className="round-action alert" onClick={() => setSection("Notifications")}><Bell/><i/></button>
        <button className="avatar small" onClick={() => setSection("Profile")}>Y</button>
      </div>
      <button className="mobile-menu" onClick={() => setMobileMenu(!mobileMenu)}><Menu/></button>
    </header>

    <div className="layout">
      <aside className={mobileMenu ? "left-sidebar show" : "left-sidebar"}>
        <div className="profile-short"><div className="avatar">Y</div><div><b>Your Profile</b><small>@yourname</small></div></div>
        <div className="side-label">MENU</div>
        {nav.map(n => <button key={n.name} className={section === n.name ? "side-link selected" : "side-link"} onClick={() => { setSection(n.name); setMobileMenu(false); }}><span className="side-icon" style={{background:n.color}}><n.icon size={17}/></span>{n.name}{n.name === "Notifications" && <em>3</em>}</button>)}
        <div className="sidebar-footer">TC NOVA · Community demo</div>
      </aside>

      <main className="main-content">
        <div className="page-heading"><div><span className="eyebrow">YOUR COMMUNITY</span><h1>{currentTitle}</h1></div><button className="outline-btn"><Globe2 size={16}/> Discover</button></div>

        {section === "Home" ? <>
          <section className="welcome-card"><div><span className="welcome-tag">WELCOME TO YOUR SPACE</span><h2>Connect. Share. Belong.</h2><p>A place for your people, stories and everyday moments.</p></div><div className="welcome-art"><div className="orb orb-one"/><div className="orb orb-two"/><Users size={54}/></div></section>
          <section className="stories-card"><div className="section-head"><h3>Stories</h3><button onClick={() => notify("Story creation is a demo preview")}>See all</button></div><div className="stories-row">{stories.map((s,i)=><button className="story" key={s.name} onClick={() => notify(i===0 ? "Create story preview" : s.name + "'s story preview")}><span className="story-art" style={{background:s.color}}>{s.initial}</span><b>{s.name}</b></button>)}</div></section>
          <section className="composer card"><div className="composer-top"><div className="avatar">Y</div><button className="composer-input" onClick={() => document.getElementById("post-input")?.focus()}>What's on your mind?</button></div><textarea id="post-input" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Share something with your community..."/><div className="composer-bottom"><button onClick={() => notify("Photo picker will be connected in the next stage")}><Image color="#26a269"/> Photo</button><button onClick={() => notify("Live streaming requires provider setup")}><Video color="#e04f68"/> Live</button><button onClick={() => notify("Feeling picker preview")}><Smile color="#e5a32a"/> Feeling</button><button className="post-btn" onClick={publish}><Send size={16}/> Post</button></div></section>
          <div className="feed-tabs"><button className="active">For you</button><button onClick={() => notify("Following feed preview")}>Following</button><button onClick={() => notify("Latest feed preview")}>Latest</button></div>
          {posts.map(post => <article className="post card" key={post.id}><div className="post-head"><div className="avatar">{post.name[0]}</div><div className="post-author"><b>{post.name}</b><small>{post.handle} · {post.time}</small></div><button className="icon-plain" onClick={() => notify("Post options preview")}><MoreHorizontal/></button></div><p className="post-text">{post.text}</p>{post.image && <img className="post-image" src={post.image} alt="Community post"/>}<div className="post-stats"><span>💙 {post.likes} likes</span><span>{post.comments} comments</span></div><div className="post-actions"><button className={post.liked ? "liked" : ""} onClick={() => toggleLike(post.id)}><ThumbsUp size={18}/> Like</button><button onClick={() => setCommentFor(post.id)}><MessageCircle size={18}/> Comment</button><button onClick={() => notify("Share link copied in demo")}><Share2 size={18}/> Share</button><button className={saved.includes(post.id) ? "saved" : ""} onClick={() => toggleSave(post.id)}><Bookmark size={18}/> Save</button></div></article>)}
        </> : <section className="section-placeholder card"><div className="placeholder-icon"><Compass size={30}/></div><h2>{section}</h2><p>This screen is part of the TC NOVA app foundation. Its real data and actions will be connected after the backend and authentication are configured.</p><div className="quick-grid">{nav.filter(n => n.name !== section).slice(0,6).map(n => <button key={n.name} onClick={() => setSection(n.name)}><n.icon size={19}/><span>{n.name}</span></button>)}</div></section>}
      </main>

      <aside className="right-sidebar">
        <section className="right-card"><div className="section-head"><h3>People you may know</h3><button onClick={() => setSection("Friends")}>See all</button></div>{["Meena K","Vijay S","Nila R"].map((name,i)=><div className="person" key={name}><div className={"avatar person-"+i}>{name[0]}</div><div className="person-info"><b>{name}</b><small>{i+2} mutual friends</small></div><button onClick={() => notify("Friend request preview") }><Plus size={17}/></button></div>)}</section>
        <section className="right-card"><div className="section-head"><h3>Trending</h3><button onClick={() => notify("Explore topics preview")}>Explore</button></div>{["#TCNOVA","#CommunityFirst","#NewConnections"].map((tag,i)=><div className="trend" key={tag}><small>Trending in community</small><b>{tag}</b><small>{24-i*6} new posts</small></div>)}</section>
        <section className="right-card event-card"><div className="section-head"><h3>Upcoming event</h3><CalendarDays size={18}/></div><b>Community Connect</b><p>Meet new people and share ideas.</p><button className="event-btn" onClick={() => setSection("Events")}>View event</button></section>
        <div className="legal-links">Privacy · Terms · Help · About<br/>© 2026 TC NOVA</div>
      </aside>
    </div>
    {commentFor !== null && <div className="modal-backdrop" onClick={() => setCommentFor(null)}><div className="modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setCommentFor(null)}><X/></button><h3>Comments</h3><p>Comments will connect to the live social backend in the next stage.</p><div className="comment-input"><input placeholder="Write a comment..." disabled/><button disabled><Send size={16}/></button></div></div></div>}
    {toast && <div className="toast">{toast}</div>}
    <nav className="mobile-bottom">{nav.slice(0,5).map(n=><button key={n.name} className={section===n.name?"active":""} onClick={()=>setSection(n.name)}><n.icon size={20}/><small>{n.name}</small></button>)}</nav>
  </div>;
}