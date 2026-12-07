import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Bell, Bookmark, CalendarDays, Check, Compass, Flag, Globe2, Home, Image,
  Menu, MessageCircle, MoreHorizontal, Search, Send, Settings, Shield,
  Smile, Store, ThumbsUp, Share2, Users, Video, UserRound, X, LogIn, UserPlus, RefreshCw, Gamepad2
} from "lucide-react";
import { createClient, type User } from "@supabase/supabase-js";

const supabase = createClient(
  "https://qkmljuuusfjowexvybvy.supabase.co",
  "sb_publishable_Wi6gltM_xFm1m4Dlgq727Q_83Rn58y2"
);

type Section = "Home" | "Friends" | "Messages" | "Notifications" | "Groups" | "Pages" | "Events" | "Saved" | "Live" | "Marketplace" | "Profile" | "Settings" | "Super Admin" | "Memories" | "Help & Safety" | "Watch" | "Gaming";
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
type Member = { user_id: string; display_name: string; avatar_url: string | null; bio: string | null; allow_profile_follow?: boolean };
type FriendRequest = { id: string; sender_id: string; receiver_id: string; status: string; created_at: string; other_id: string; other_name: string };
type ChatThread = { id: string; thread_type: string; title: string | null; created_at: string; peer_id: string | null; peer_name: string; preview: string; unread: number };
type ChatMessage = { id: string; sender_id: string; message_type: string; body: string | null; created_at: string };
type Notice = { id: string; kind: "system" | "friend" | "message" | "event"; title: string; body: string; created_at: string; thread_id?: string; event_id?: string };
type SocialGroup = { id:string; name:string; description:string; category:string; privacy:"public"|"private"; cover_url:string|null; created_by:string; created_at:string; my_role?:string; my_status?:string };
type GroupRequest = { id:string; group_id:string; user_id:string; status:string; created_at:string; member_name:string };
type SocialPage = {id:string;owner_id:string;name:string;username:string;category:string;about:string;website:string|null;my_role?:string};
type SocialEvent = {id:string;host_id:string;title:string;description:string;location:string;starts_at:string;ends_at:string|null;visibility:string;my_response?:string;my_invite_id?:string;my_invite_status?:string;inviter_id?:string};
type SocialStory = {id:string;author_id:string;media_url:string;caption:string;expires_at:string;author_name:string;avatar_url:string|null};
type MarketplaceListing = {id:string;seller_id:string;title:string;description:string;category:string;price_inr:number;condition:string;location:string;image_url:string|null;status:string;seller_name:string};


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
  { name: "Settings", icon: Settings, color: "#65758b" },
  { name: "Super Admin", icon: Shield, color: "#34445f" },
  { name: "Memories", icon: CalendarDays, color: "#8a62d6" },
  { name: "Help & Safety", icon: Shield, color: "#287f86" },
  { name: "Watch", icon: Video, color: "#d94f6b" },
  { name: "Gaming", icon: Gamepad2, color: "#7b61d1" }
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
  const [feedMode, setFeedMode] = useState<"public"|"following">("public");
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [draftPhotoUrl, setDraftPhotoUrl] = useState("");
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
  const [members, setMembers] = useState<Member[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSending, setChatSending] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [noticeLoading, setNoticeLoading] = useState(false);
  const [groups,setGroups] = useState<SocialGroup[]>([]);
  const [groupsLoading,setGroupsLoading] = useState(false);
  const [groupRequests,setGroupRequests] = useState<GroupRequest[]>([]);
  const [selectedGroup,setSelectedGroup] = useState<SocialGroup|null>(null);
  const [groupPosts,setGroupPosts] = useState<Post[]>([]);
  const [groupPostsLoading,setGroupPostsLoading] = useState(false);
  const [groupPostDraft,setGroupPostDraft] = useState("");
  const [groupCreateOpen,setGroupCreateOpen] = useState(false);
  const [groupName,setGroupName] = useState("");
  const [groupDescription,setGroupDescription] = useState("");
  const [groupCategory,setGroupCategory] = useState("Career");
  const [groupPrivacy,setGroupPrivacy] = useState<"public"|"private">("public");
  const [profile, setProfile] = useState({ display_name: "", bio: "", avatar_url: "", cover_url: "", location: "", workplace: "", education: "", website: "", profile_visibility: "members", visible: true, allow_profile_follow: true });
  const [settings, setSettings] = useState({ profile_visibility: "members", allow_friend_requests: "everyone", allow_messages: "everyone", show_online_status: false, show_last_seen: false, show_profile_photo: true, allow_group_invites: true, allow_search_by_name: true, push_notifications: true, email_notifications: false, mute_unknown_users: false });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [featureFlags, setFeatureFlags] = useState<{feature_key:string;enabled:boolean;description:string}[]>([]);
  const [savedPosts,setSavedPosts] = useState<Post[]>([]);
  const [savedPostIds,setSavedPostIds] = useState<string[]>([]);
  const [hiddenPostIds,setHiddenPostIds] = useState<string[]>([]);
  const [openPostMenu,setOpenPostMenu] = useState<string|null>(null);
  const [reportingPost,setReportingPost] = useState<Post|null>(null);
  const [reportReason,setReportReason] = useState("Spam or misleading content");
  const [pages,setPages] = useState<SocialPage[]>([]);
  const [pagesLoading,setPagesLoading] = useState(false);
  const [pageCreateOpen,setPageCreateOpen] = useState(false);
  const [pageName,setPageName] = useState("");
  const [pageUsername,setPageUsername] = useState("");
  const [pageCategory,setPageCategory] = useState("Community");
  const [pageAbout,setPageAbout] = useState("");
  const [selectedPage,setSelectedPage] = useState<SocialPage|null>(null);
  const [pagePosts,setPagePosts] = useState<Post[]>([]);
  const [pagePostDraft,setPagePostDraft] = useState("");
  const [pagePostsLoading,setPagePostsLoading] = useState(false);
  const [groupCoverFile,setGroupCoverFile] = useState<File|null>(null);
  const [events,setEvents] = useState<SocialEvent[]>([]);
  const [eventManageFor,setEventManageFor] = useState<string|null>(null);
  const [eventInviteRows,setEventInviteRows] = useState<{id:string;invitee_id:string;status:string;invitee_name:string;created_at:string}[]>([]);
  const [eventRsvpRows,setEventRsvpRows] = useState<{user_id:string;response:string;display_name:string;updated_at:string}[]>([]);
  const [quizIndex,setQuizIndex] = useState(0);
  const [quizScore,setQuizScore] = useState(0);
  const [quizDone,setQuizDone] = useState(false);
  const [quizAnswer,setQuizAnswer] = useState<number|null>(null);
  const [eventsLoading,setEventsLoading] = useState(false);
  const [eventCreateOpen,setEventCreateOpen] = useState(false);
  const [eventTitle,setEventTitle] = useState("");
  const [eventDescription,setEventDescription] = useState("");
  const [eventLocation,setEventLocation] = useState("");
  const [eventStartsAt,setEventStartsAt] = useState("");
  const [eventVisibility,setEventVisibility] = useState("public");
  const [stories,setStories] = useState<SocialStory[]>([]);
  const [storyCaption,setStoryCaption] = useState("");
  const [storyVisibility,setStoryVisibility] = useState("friends");
  const [storySaving,setStorySaving] = useState(false);
  const [activeStory,setActiveStory] = useState<SocialStory|null>(null);
  const [blockedMembers,setBlockedMembers] = useState<{id:string;name:string}[]>([]);
  const [listings,setListings] = useState<MarketplaceListing[]>([]);
  const [listingsLoading,setListingsLoading] = useState(false);
  const [listingCreateOpen,setListingCreateOpen] = useState(false);
  const [listingTitle,setListingTitle] = useState("");
  const [listingDescription,setListingDescription] = useState("");
  const [listingCategory,setListingCategory] = useState("Books");
  const [listingPrice,setListingPrice] = useState("0");
  const [listingCondition,setListingCondition] = useState("good");
  const [listingLocation,setListingLocation] = useState("");
  const [listingPhoto,setListingPhoto] = useState<File|null>(null);
  const [marketplaceQueue,setMarketplaceQueue] = useState<MarketplaceListing[]>([]);
  const [memories,setMemories] = useState<Post[]>([]);
  const [memoriesLoading,setMemoriesLoading] = useState(false);
  const [liveRooms,setLiveRooms] = useState<{id:string;host_id:string;title:string;topic:string;room_visibility:string;status:string;scheduled_at:string|null;host_name:string;my_status?:string}[]>([]);
  const [liveLoading,setLiveLoading] = useState(false);
  const [liveCreateOpen,setLiveCreateOpen] = useState(false);
  const [liveTitle,setLiveTitle] = useState("");
  const [liveTopic,setLiveTopic] = useState("Career discussion");
  const [liveVisibility,setLiveVisibility] = useState("members");
  const [liveScheduledAt,setLiveScheduledAt] = useState("");
  const [liveRequests,setLiveRequests] = useState<{participant_id:string;user_id:string;display_name:string;requested_at:string}[]>([]);
  const [liveRequestsFor,setLiveRequestsFor] = useState<string|null>(null);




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
    if (viewerId) {
      const { data: follows, error: followsError } = await supabase.from("tc_chat_follows").select("followed_id").eq("follower_id", viewerId);
      if (followsError) notify("Following list could not load: " + followsError.message);
      setFollowingIds((follows ?? []).map((f: any) => f.followed_id));
    } else setFollowingIds([]);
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
  const visibleFeedPosts = useMemo(() => {
    const source = feedMode === "following" ? filteredPosts.filter(p => followingIds.includes(p.author_id)) : filteredPosts;
    return source.filter(p => !hiddenPostIds.includes(p.id));
  }, [feedMode, filteredPosts, followingIds, hiddenPostIds]);

  const followProfile = async (targetId: string) => {
    if (!user) { setLoginOpen(true); return; }
    if (targetId === user.id) return;
    const alreadyFollowing = followingIds.includes(targetId);
    setBusy(true);
    const result = alreadyFollowing
      ? await supabase.from("tc_chat_follows").delete().eq("follower_id", user.id).eq("followed_id", targetId)
      : await supabase.from("tc_chat_follows").insert({ follower_id: user.id, followed_id: targetId });
    setBusy(false);
    if (result.error) { notify((alreadyFollowing ? "Unfollow" : "Follow") + " failed: " + result.error.message); return; }
    setFollowingIds(current => alreadyFollowing ? current.filter(id => id !== targetId) : [...current, targetId]);
    notify(alreadyFollowing ? "You unfollowed this member." : "You are now following this member.");
  };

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

  const uploadPostPhoto = async (file: File) => {
    if (!user) { setLoginOpen(true); return; }
    if (!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type)) { notify("Choose a JPG, PNG, WEBP or AVIF image."); return; }
    if (file.size > 8 * 1024 * 1024) { notify("Photo must be 8 MB or smaller."); return; }
    setBusy(true);
    const bucket = "tc-community-photos";
    const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const objectPath = user.id + "/" + crypto.randomUUID() + "." + extension;
    const { error: uploadError } = await supabase.storage.from(bucket).upload(objectPath, file, { contentType: file.type, upsert: false });
    if (uploadError) { setBusy(false); notify("Photo upload failed: " + uploadError.message); return; }
    const { error: mediaError } = await supabase.from("tc_social_media").insert({ owner_id: user.id, bucket_id: bucket, object_path: objectPath, media_kind: "post_photo", visibility: "public", context_id: null });
    if (mediaError) { await supabase.storage.from(bucket).remove([objectPath]); setBusy(false); notify("Photo could not be attached: " + mediaError.message); return; }
    const { data: signed, error: signedError } = await supabase.storage.from(bucket).createSignedUrl(objectPath, 60 * 60 * 24 * 365);
    setBusy(false);
    if (signedError || !signed?.signedUrl) { notify("Photo uploaded, but its preview could not be created."); return; }
    setDraftPhotoUrl(signed.signedUrl);
    notify("Photo added to your post. Press Post to share it.");
  };

  const publish = async () => {
    if (!user) { setLoginOpen(true); return; }
    if ((!draft.trim() && !draftPhotoUrl) || busy) return;
    setBusy(true);
    const { error } = await supabase.from("tc_social_posts").insert({
      author_id: user.id,
      body: draft.trim(),
      media_url: draftPhotoUrl || null,
      post_visibility: "public",
      comments_enabled: true
    });
    setBusy(false);
    if (error) notify("Post was not published: " + error.message);
    else {
      setDraft("");
      setDraftPhotoUrl("");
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

  const reportComment=async(comment:Comment)=>{
    if(!user){setLoginOpen(true);return;}
    const reason=window.prompt("Why are you reporting this comment?","Harassment or abusive content");
    if(!reason||reason.trim().length<3)return;
    const {error}=await supabase.from("tc_chat_reports").insert({reporter_id:user.id,reported_user_id:comment.author_id,target_type:"comment",target_id:comment.id,reason:reason.trim().slice(0,1000),status:"open"});
    if(error)notify("Comment report could not be sent: "+error.message);else notify("Comment reported to moderation.");
  };
  const deleteComment=async(comment:Comment)=>{
    if(!user||!commentsFor||comment.author_id!==user.id)return;
    if(!window.confirm("Delete this comment?"))return;
    const {error}=await supabase.from("tc_social_post_comments").delete().eq("id",comment.id).eq("author_id",user.id);
    if(error){notify("Comment could not be deleted: "+error.message);return;}
    await loadComments(commentsFor);await refreshFeed(user.id);notify("Comment deleted.");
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


  const loadFriends = useCallback(async () => {
    if (!user) { setMembers([]); setFriendRequests([]); return; }
    setFriendsLoading(true);
    const [{ data: profileRows, error: profileError }, { data: requestRows, error: requestError }] = await Promise.all([
      supabase.from("tc_chat_profiles").select("user_id,display_name,avatar_url,bio,allow_profile_follow").eq("visible", true).order("updated_at", { ascending: false }).limit(60),
      supabase.from("tc_chat_friend_requests").select("id,sender_id,receiver_id,status,created_at").or("sender_id.eq." + user.id + ",receiver_id.eq." + user.id).order("created_at", { ascending: false }).limit(100)
    ]);
    if (profileError || requestError) notify("Friends could not be loaded: " + (profileError?.message || requestError?.message));
    const requestData = requestRows ?? [];
    const otherIds = [...new Set(requestData.map((r: any) => r.sender_id === user.id ? r.receiver_id : r.sender_id))];
    const profileMap = new Map((profileRows ?? []).map((p: any) => [p.user_id, p]));
    setMembers((profileRows ?? []).filter((p: any) => p.user_id !== user.id).map((p: any) => ({ ...p, display_name: p.display_name || "Community member" })));
    setFriendRequests(requestData.map((r: any) => ({
      ...r,
      other_id: r.sender_id === user.id ? r.receiver_id : r.sender_id,
      other_name: (profileMap.get(r.sender_id === user.id ? r.receiver_id : r.sender_id) as any)?.display_name || "Community member"
    })));
    if (otherIds.length && otherIds.some(id => !profileMap.has(id))) {
      const { data: moreProfiles } = await supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id", otherIds);
      const names = new Map((moreProfiles ?? []).map((p: any) => [p.user_id, p.display_name || "Community member"]));
      setFriendRequests(requestData.map((r: any) => {
        const other = r.sender_id === user.id ? r.receiver_id : r.sender_id;
        return { ...r, other_id: other, other_name: names.get(other) || (profileMap.get(other) as any)?.display_name || "Community member" };
      }));
    }
    setFriendsLoading(false);
  }, [user?.id]);

  const sendFriendRequest = async (targetId: string) => {
    if (!user) { setLoginOpen(true); return; }
    if (targetId === user.id) return;
    setBusy(true);
    const { data: existing, error: lookupError } = await supabase.from("tc_chat_friend_requests")
      .select("id,sender_id,receiver_id,status")
      .or("and(sender_id.eq." + user.id + ",receiver_id.eq." + targetId + "),and(sender_id.eq." + targetId + ",receiver_id.eq." + user.id + ")")
      .limit(1).maybeSingle();
    if (lookupError) { notify("Request check failed: " + lookupError.message); setBusy(false); return; }
    if (existing?.status === "accepted") { notify("You are already friends."); setBusy(false); return; }
    if (existing?.status === "pending") { notify(existing.sender_id === user.id ? "Friend request already sent." : "This member has sent you a request."); setBusy(false); return; }
    if (existing?.status === "declined") {
      const { error } = await supabase.from("tc_chat_friend_requests").delete().eq("id", existing.id);
      if (error) { notify("Could not refresh request: " + error.message); setBusy(false); return; }
    }
    const { error } = await supabase.from("tc_chat_friend_requests").insert({ sender_id: user.id, receiver_id: targetId, status: "pending" });
    setBusy(false);
    if (error) notify("Friend request failed: " + error.message);
    else { notify("Friend request sent."); await loadFriends(); }
  };

  const updateFriendRequest = async (request: FriendRequest, action: "accepted" | "declined" | "remove" | "cancel") => {
    if (!user) { setLoginOpen(true); return; }
    setBusy(true);
    const result = action === "accepted" || action === "declined"
      ? await supabase.from("tc_chat_friend_requests").update({ status: action }).eq("id", request.id).eq("receiver_id", user.id).eq("status", "pending")
      : await supabase.from("tc_chat_friend_requests").delete().eq("id", request.id).or("sender_id.eq." + user.id + ",receiver_id.eq." + user.id);
    setBusy(false);
    if (result.error) notify("Friend request update failed: " + result.error.message);
    else { notify(action === "accepted" ? "Friend request accepted." : action === "declined" ? "Request declined." : action === "cancel" ? "Request cancelled." : "Friend removed."); await loadFriends(); }
  };

  const loadConversations = useCallback(async () => {
    if (!user) { setThreads([]); setActiveThread(null); setChatMessages([]); return; }
    const { data: myMembers, error } = await supabase.from("tc_chat_members").select("thread_id,last_read_at").eq("user_id", user.id);
    if (error) { notify("Messages could not load: " + error.message); return; }
    const ids = [...new Set((myMembers ?? []).map((m: any) => m.thread_id))];
    if (!ids.length) { setThreads([]); setActiveThread(null); setChatMessages([]); return; }
    const [{ data: threadRows }, { data: allMembers }, { data: messageRows }] = await Promise.all([
      supabase.from("tc_chat_threads").select("id,thread_type,title,created_at").in("id", ids).order("created_at", { ascending: false }),
      supabase.from("tc_chat_members").select("thread_id,user_id,last_read_at").in("thread_id", ids),
      supabase.from("tc_chat_messages").select("id,thread_id,sender_id,body,message_type,created_at").in("thread_id", ids).order("created_at", { ascending: false }).limit(200)
    ]);
    const peerIds = [...new Set((allMembers ?? []).filter((m: any) => m.user_id !== user.id).map((m: any) => m.user_id))];
    const { data: profileRows } = peerIds.length ? await supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id", peerIds) : { data: [] as any[] };
    const names = new Map((profileRows ?? []).map((p: any) => [p.user_id, p.display_name || "Community member"]));
    const mapped = (threadRows ?? []).map((t: any) => {
      const peer = (allMembers ?? []).find((m: any) => m.thread_id === t.id && m.user_id !== user.id);
      const mine = myMembers?.find((m: any) => m.thread_id === t.id);
      const latest = (messageRows ?? []).find((m: any) => m.thread_id === t.id);
      const unread = (messageRows ?? []).filter((m: any) => m.thread_id === t.id && m.sender_id !== user.id && (!mine?.last_read_at || new Date(m.created_at) > new Date(mine.last_read_at))).length;
      return { ...t, peer_id: peer?.user_id ?? null, peer_name: t.thread_type === "group" ? t.title || "Group conversation" : names.get(peer?.user_id) || "Community member", preview: latest ? latest.message_type === "voice" ? "Voice message" : latest.body || "Message" : "Start the conversation", unread };
    });
    setThreads(mapped);
    if (activeThread) {
      const refreshed = mapped.find((t: any) => t.id === activeThread.id);
      if (refreshed) setActiveThread(refreshed);
    }
  }, [user?.id, activeThread?.id]);

  const openConversation = async (thread: ChatThread) => {
    if (!user) { setLoginOpen(true); return; }
    setActiveThread(thread);
    setChatLoading(true);
    const { data, error } = await supabase.from("tc_chat_messages")
      .select("id,sender_id,message_type,body,created_at")
      .eq("thread_id", thread.id).order("created_at", { ascending: true }).limit(100);
    if (error) notify("Conversation could not load: " + error.message);
    setChatMessages(data ?? []);
    await supabase.from("tc_chat_members").update({ last_read_at: new Date().toISOString() }).eq("thread_id", thread.id).eq("user_id", user.id);
    setChatLoading(false);
    void loadConversations();
  };

  const startDirectChat = async (otherId: string) => {
    if (!user) { setLoginOpen(true); return; }
    setBusy(true);
    const { data: threadId, error } = await supabase.rpc("tc_chat_start_direct", { p_other_user_id: otherId });
    setBusy(false);
    if (error || !threadId) { notify("Could not start chat: " + (error?.message || "Conversation unavailable.")); return; }
    await loadConversations();
    const { data: thread } = await supabase.from("tc_chat_threads").select("id,thread_type,title,created_at").eq("id", threadId).maybeSingle();
    if (thread) {
      const profile = members.find(m => m.user_id === otherId);
      await openConversation({ ...thread, peer_id: otherId, peer_name: profile?.display_name || "Community member", preview: "Start the conversation", unread: 0 });
    }
    setSection("Messages");
  };

  const sendChatMessage = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !activeThread || !chatDraft.trim() || chatSending) return;
    const body = chatDraft.trim();
    if (body.length > 2000) { notify("Message must be 2,000 characters or fewer."); return; }
    setChatSending(true);
    const { error } = await supabase.from("tc_chat_messages").insert({
      thread_id: activeThread.id, sender_id: user.id, message_type: "text", body,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString()
    });
    setChatSending(false);
    if (error) notify("Message not sent: " + error.message);
    else { setChatDraft(""); await openConversation(activeThread); await loadConversations(); }
  };

  const loadNotifications = useCallback(async () => {
    if (!user) { setNotices([]); return; }
    setNoticeLoading(true);
    const [{ data: systemRows, error }, { data: friendRows }, { data: mine }, { data: eventInvites }] = await Promise.all([
      supabase.from("tc_notifications").select("id,title,body,is_read,created_at").eq("user_id", user.id).eq("is_read", false).order("created_at", { ascending: false }).limit(30),
      supabase.from("tc_chat_friend_requests").select("id,sender_id,receiver_id,status,created_at").eq("receiver_id", user.id).eq("status", "pending").order("created_at", { ascending: false }).limit(20),
      supabase.from("tc_chat_members").select("thread_id,last_read_at").eq("user_id", user.id),
      supabase.from("tc_social_event_invites").select("id,event_id,inviter_id,created_at").eq("invitee_id",user.id).eq("status","pending").order("created_at",{ascending:false}).limit(20)
    ]);
    if (error) notify("Notifications could not load: " + error.message);
    const result: Notice[] = (systemRows ?? []).map((n: any) => ({ id: n.id, kind: "system", title: n.title || "Notification", body: n.body || "", created_at: n.created_at }));
    (friendRows ?? []).forEach((n: any) => result.push({ id: n.id, kind: "friend", title: "New friend request", body: "Open Friends to respond to this request.", created_at: n.created_at }));
    const inviteRows=eventInvites??[];
    if(inviteRows.length){
      const inviterIds=[...new Set(inviteRows.map((n:any)=>n.inviter_id))];
      const {data:inviterProfiles}=await supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id",inviterIds);
      const inviterMap=new Map((inviterProfiles??[]).map((p:any)=>[p.user_id,p.display_name||"A friend"]));
      inviteRows.forEach((n:any)=>result.push({id:n.id,kind:"event",title:"Event invitation",body:(inviterMap.get(n.inviter_id)||"A friend")+" invited you to an event. Open Events to respond.",created_at:n.created_at,event_id:n.event_id}));
    }
    const ids = (mine ?? []).map((m: any) => m.thread_id);
    if (ids.length) {
      const { data: messages } = await supabase.from("tc_chat_messages").select("id,thread_id,sender_id,body,created_at").in("thread_id", ids).neq("sender_id", user.id).order("created_at", { ascending: false }).limit(100);
      const seen = new Set<string>();
      (messages ?? []).forEach((m: any) => {
        const own = mine?.find((x: any) => x.thread_id === m.thread_id);
        if ((!own?.last_read_at || new Date(m.created_at) > new Date(own.last_read_at)) && !seen.has(m.thread_id)) {
          seen.add(m.thread_id);
          result.push({ id: m.id, kind: "message", title: "New message", body: m.body || "You received a message.", created_at: m.created_at, thread_id: m.thread_id });
        }
      });
    }
    setNotices(result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    setNoticeLoading(false);
  }, [user?.id]);

  const loadGroups = useCallback(async () => {
    setGroupsLoading(true);
    const [{data:rows,error},memberResult,requestResult]=await Promise.all([
      supabase.from("tc_social_groups").select("id,name,description,category,privacy,cover_url,created_by,created_at").order("created_at",{ascending:false}).limit(80),
      user?supabase.from("tc_social_group_members").select("group_id,role,status").eq("user_id",user.id):Promise.resolve({data:[] as any[],error:null}),
      user?supabase.from("tc_social_group_join_requests").select("id,group_id,user_id,status,created_at").eq("status","pending").order("created_at",{ascending:false}).limit(60):Promise.resolve({data:[] as any[],error:null})
    ]);
    if(error)notify("Groups could not load: "+error.message);
    const memberships=memberResult.data??[];
    const roleMap=new Map(memberships.map((m:any)=>[m.group_id,m]));
    const requests=requestResult.data??[];
    const pendingSet=new Set(requests.filter((r:any)=>r.user_id===user?.id).map((r:any)=>r.group_id));
    setGroups((rows??[]).map((g:any)=>({...g,my_role:roleMap.get(g.id)?.role,my_status:roleMap.get(g.id)?.status||(pendingSet.has(g.id)?"pending":undefined)})));
    const ids=[...new Set(requests.map((r:any)=>r.user_id))];
    const {data:profiles}=ids.length?await supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id",ids):{data:[] as any[]};
    const names=new Map((profiles??[]).map((p:any)=>[p.user_id,p.display_name||"Community member"]));
    setGroupRequests(requests.map((r:any)=>({...r,member_name:names.get(r.user_id)||"Community member"})));
    setGroupsLoading(false);
  },[user?.id]);

  const loadGroupPosts=useCallback(async(group:SocialGroup)=>{
    setGroupPostsLoading(true);
    const {data,error}=await supabase.from("tc_social_posts").select("id,author_id,body,media_url,post_visibility,created_at,comments_enabled").eq("group_id",group.id).order("created_at",{ascending:false}).limit(40);
    if(error){notify("Group posts could not load: "+error.message);setGroupPosts([]);setGroupPostsLoading(false);return;}
    const rows=data??[];const ids=[...new Set(rows.map((p:any)=>p.author_id))];
    const {data:profiles}=ids.length?await supabase.from("tc_chat_profiles").select("user_id,display_name,avatar_url").in("user_id",ids):{data:[] as any[]};
    const map=new Map((profiles??[]).map((p:any)=>[p.user_id,p]));
    setGroupPosts(rows.map((p:any)=>{const profile=map.get(p.author_id) as any;return {...p,name:profile?.display_name||"TC NOVA Member",avatar_url:profile?.avatar_url??null,likes:0,comments:0,liked:false};}));
    setGroupPostsLoading(false);
  },[]);

  const joinGroup=async(group:SocialGroup)=>{
    if(!user){setLoginOpen(true);return;}setBusy(true);
    const {data,error}=await supabase.rpc("tc_social_join_group",{p_group_id:group.id});setBusy(false);
    if(error){notify("Could not join group: "+error.message);return;}
    notify(data==="joined"?"You joined the group.":"Join request sent to the group admins.");
    setSelectedGroup(current=>current?.id===group.id?{...current,my_status:data==="joined"?"active":"pending",my_role:current.my_role}:current);
    await loadGroups();
  };

  const createGroup=async(event:FormEvent)=>{
    event.preventDefault();if(!user){setLoginOpen(true);return;}if(!groupName.trim()||busy)return;if(groupCoverFile&&(!["image/jpeg","image/png","image/webp","image/avif"].includes(groupCoverFile.type)||groupCoverFile.size>8*1024*1024)){notify("Group cover must be JPG, PNG, WEBP or AVIF and no larger than 8 MB.");return;}setBusy(true);
    const {data,error}=await supabase.from("tc_social_groups").insert({name:groupName.trim(),description:groupDescription.trim(),category:groupCategory,privacy:groupPrivacy,created_by:user.id}).select("id,name,description,category,privacy,cover_url,created_by,created_at").single();
    if(error||!data){setBusy(false);notify("Group could not be created: "+(error?.message||"Please try again."));return;}
    let groupData=data;
    if(groupCoverFile){
      const file=groupCoverFile;const ext=file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";const path=user.id+"/"+crypto.randomUUID()+"."+ext;
      const {error:upErr}=await supabase.storage.from("tc-community-photos").upload(path,file,{contentType:file.type,upsert:false});
      if(!upErr){
        const {data:signed}=await supabase.storage.from("tc-community-photos").createSignedUrl(path,60*60*25);
        if(signed?.signedUrl){
          const visibility=groupPrivacy==="private"?"group":"public";
          const {error:mediaErr}=await supabase.from("tc_social_media").insert({owner_id:user.id,bucket_id:"tc-community-photos",object_path:path,media_kind:"group_photo",visibility,context_id:data.id});
          if(!mediaErr){const {data:updated}=await supabase.from("tc_social_groups").update({cover_url:signed.signedUrl}).eq("id",data.id).select("id,name,description,category,privacy,cover_url,created_by,created_at").single();if(updated)groupData=updated;}
        }
      }else notify("Group created; cover photo upload failed: "+upErr.message);
    }
    setBusy(false);setGroupCoverFile(null);setGroupName("");setGroupDescription("");setGroupPrivacy("public");setGroupCategory("Career");setGroupCreateOpen(false);notify("Your group has been created.");await loadGroups();setSelectedGroup({...groupData,my_role:"owner",my_status:"active"});
  };

  const reviewGroupRequest=async(request:GroupRequest,approve:boolean)=>{
    setBusy(true);const {error}=await supabase.rpc("tc_social_review_group_request",{p_request_id:request.id,p_approve:approve});setBusy(false);
    if(error){notify("Request could not be updated: "+error.message);return;}notify(approve?"Member request approved.":"Member request declined.");await loadGroups();
  };

  const leaveGroup=async(group:SocialGroup)=>{
    if(!user||!window.confirm("Leave "+group.name+"?"))return;
    const {error}=await supabase.from("tc_social_group_members").delete().eq("group_id",group.id).eq("user_id",user.id);
    if(error){notify("Could not leave group: "+error.message);return;}setSelectedGroup(null);notify("You left the group.");await loadGroups();
  };

  const publishGroupPost=async(event:FormEvent)=>{
    event.preventDefault();if(!user){setLoginOpen(true);return;}if(!selectedGroup||!groupPostDraft.trim()||busy)return;setBusy(true);
    const {error}=await supabase.from("tc_social_posts").insert({author_id:user.id,group_id:selectedGroup.id,body:groupPostDraft.trim(),post_visibility:"members",comments_enabled:true});
    setBusy(false);if(error){notify("Group post could not be published: "+error.message);return;}setGroupPostDraft("");await loadGroupPosts(selectedGroup);
  };

  useEffect(()=>{if(section==="Groups")void loadGroups();},[section,loadGroups]);
  useEffect(()=>{if(section==="Groups"&&selectedGroup?.my_status==="active")void loadGroupPosts(selectedGroup);else setGroupPosts([]);},[section,selectedGroup?.id,selectedGroup?.my_status,loadGroupPosts]);

  const loadAccountData = useCallback(async () => {
    if (!user) return;
    setProfileLoading(true);
    const [{ data: p, error: pe }, { data: s, error: se }] = await Promise.all([
      supabase.from("tc_chat_profiles").select("display_name,bio,avatar_url,cover_url,location,workplace,education,website,profile_visibility,visible,allow_profile_follow").eq("user_id", user.id).maybeSingle(),
      supabase.from("tc_chat_settings").select("profile_visibility,allow_friend_requests,allow_messages,show_online_status,show_last_seen,show_profile_photo,allow_group_invites,allow_search_by_name,push_notifications,email_notifications,mute_unknown_users").eq("user_id", user.id).maybeSingle()
    ]);
    if (pe || se) notify("Account settings could not load: " + (pe?.message || se?.message));
    if (p) setProfile({ display_name: p.display_name || "", bio: p.bio || "", avatar_url: p.avatar_url || "", cover_url: p.cover_url || "", location: p.location || "", workplace: p.workplace || "", education: p.education || "", website: p.website || "", profile_visibility: p.profile_visibility || "members", visible: p.visible ?? true, allow_profile_follow: p.allow_profile_follow ?? true });
    if (s) setSettings(current => ({ ...current, ...s }));
    setProfileLoading(false);
  }, [user?.id]);

  const uploadProfileImage = async (file: File, kind: "avatar" | "cover") => {
    if (!user) { setLoginOpen(true); return; }
    if (!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type)) { notify("Choose a JPG, PNG, WEBP or AVIF image."); return; }
    if (file.size > 8 * 1024 * 1024) { notify("Photo must be 8 MB or smaller."); return; }
    setProfileSaving(true);
    const bucket = kind === "avatar" ? "tc-community-avatars" : "tc-community-photos";
    const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const objectPath = user.id + "/" + crypto.randomUUID() + "." + extension;
    const { error: uploadError } = await supabase.storage.from(bucket).upload(objectPath, file, { contentType: file.type, upsert: false });
    if (uploadError) { setProfileSaving(false); notify("Photo upload failed: " + uploadError.message); return; }
    const { error: mediaError } = await supabase.from("tc_social_media").insert({
      owner_id: user.id, bucket_id: bucket, object_path: objectPath,
      media_kind: kind === "avatar" ? "profile_photo" : "cover_photo",
      visibility: profile.profile_visibility, context_id: null
    });
    if (mediaError) { setProfileSaving(false); notify("Photo uploaded but could not be attached: " + mediaError.message); return; }
    const { data: signed, error: signedError } = await supabase.storage.from(bucket).createSignedUrl(objectPath, 60 * 60 * 24 * 365);
    setProfileSaving(false);
    if (signedError || !signed?.signedUrl) { notify("Photo uploaded. Please refresh and try again."); return; }
    setProfile(v => ({ ...v, [kind === "avatar" ? "avatar_url" : "cover_url"]: signed.signedUrl }));
    notify(kind === "avatar" ? "Profile photo uploaded. Save profile to apply it." : "Cover photo uploaded. Save profile to apply it.");
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) { setLoginOpen(true); return; }
    if (!profile.display_name.trim()) { notify("Please enter your display name."); return; }
    setProfileSaving(true);
    const payload = { user_id: user.id, display_name: profile.display_name.trim().slice(0, 60), bio: profile.bio.trim().slice(0, 300), avatar_url: profile.avatar_url.trim() || null, cover_url: profile.cover_url.trim() || null, location: profile.location.trim().slice(0, 100) || null, workplace: profile.workplace.trim().slice(0, 120) || null, education: profile.education.trim().slice(0, 120) || null, website: profile.website.trim().slice(0, 200) || null, profile_visibility: profile.profile_visibility, visible: profile.visible, allow_profile_follow: profile.allow_profile_follow, updated_at: new Date().toISOString() };
    const { data: existing } = await supabase.from("tc_chat_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
    const result = existing
      ? await supabase.from("tc_chat_profiles").update(payload).eq("user_id", user.id)
      : await supabase.from("tc_chat_profiles").insert(payload);
    setProfileSaving(false);
    if (result.error) { notify("Profile was not saved: " + result.error.message); return; }
    setDisplayName(payload.display_name);
    notify("Profile saved.");
  };

  const sendPasswordReset = async () => {
    if(!user?.email){notify("No sign-in email is available for this account.");return;}
    const {error}=await supabase.auth.resetPasswordForEmail(user.email,{redirectTo:window.location.origin+window.location.pathname});
    if(error)notify("Password reset email could not be sent: "+error.message);
    else notify("If email delivery is configured, a password reset link has been sent.");
  };

  const saveSettings = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) { setLoginOpen(true); return; }
    setProfileSaving(true);
    const payload = { user_id: user.id, ...settings, updated_at: new Date().toISOString() };
    const { data: existing, error: lookupError } = await supabase.from("tc_chat_settings").select("user_id").eq("user_id", user.id).maybeSingle();
    if (lookupError) { setProfileSaving(false); notify("Settings could not be checked: " + lookupError.message); return; }
    const result = existing
      ? await supabase.from("tc_chat_settings").update(payload).eq("user_id", user.id)
      : await supabase.from("tc_chat_settings").insert(payload);
    setProfileSaving(false);
    if (result.error) { notify("Settings were not saved: " + result.error.message); return; }
    const {error:profilePrivacyError}=await supabase.from("tc_chat_profiles").upsert({user_id:user.id,display_name:profile.display_name.trim()||displayName,bio:profile.bio||"",avatar_url:profile.avatar_url||null,cover_url:profile.cover_url||null,location:profile.location||null,workplace:profile.workplace||null,education:profile.education||null,website:profile.website||null,visible:profile.visible,allow_profile_follow:profile.allow_profile_follow,profile_visibility:settings.profile_visibility,updated_at:new Date().toISOString()},{onConflict:"user_id"});
    if(profilePrivacyError){notify("Settings saved, but profile privacy could not be synced: "+profilePrivacyError.message);return;}
    setProfile(v=>({...v,profile_visibility:settings.profile_visibility}));
    notify(settings.profile_visibility==="friends"?"Locked profile enabled. Only accepted friends can view it.":"Privacy and notification settings saved.");
  };

  useEffect(() => { if (user && (section === "Profile" || section === "Settings")) void loadAccountData(); }, [user?.id, section, loadAccountData]);

  useEffect(() => {
    let alive = true;
    const loadAdmin = async () => {
      if (!user) { setIsSuperAdmin(false); setFeatureFlags([]); return; }
      const { data, error } = await supabase.rpc("tc_nova_is_super_admin");
      if (!alive) return;
      const allowed = !error && data === true;
      setIsSuperAdmin(allowed);
      if (allowed) {
        const { data: flags } = await supabase.from("tc_nova_feature_flags").select("feature_key,enabled,description").order("feature_key");
        if (alive) setFeatureFlags(flags ?? []);
        const {data:queue}=await supabase.from("tc_social_marketplace_listings").select("id,seller_id,title,description,category,price_inr,condition,location,image_url,status").eq("status","pending_review").order("created_at",{ascending:true}).limit(40);
        if(alive){const ids=[...new Set((queue??[]).map((x:any)=>x.seller_id))];const {data:profiles}=ids.length?await supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id",ids):{data:[] as any[]};const names=new Map((profiles??[]).map((p:any)=>[p.user_id,p.display_name||"TC NOVA Member"]));setMarketplaceQueue((queue??[]).map((x:any)=>({...x,seller_name:(names.get(x.seller_id) as string)||"TC NOVA Member"})));}
      } else { setFeatureFlags([]); setMarketplaceQueue([]); }
    };
    void loadAdmin();
    return () => { alive = false; };
  }, [user?.id]);


  const loadSavedPosts = useCallback(async () => {
    if (!user) { setSavedPosts([]); setSavedPostIds([]); return; }
    const {data:saves,error}=await supabase.from("tc_social_saved_posts").select("post_id,created_at").eq("user_id",user.id).order("created_at",{ascending:false});
    if(error){notify("Saved posts could not load: "+error.message);return;}
    const ids=(saves??[]).map((x:any)=>x.post_id);
    setSavedPostIds(ids);
    if(!ids.length){setSavedPosts([]);return;}
    const {data:rows,error:postError}=await supabase.from("tc_social_posts").select("id,author_id,body,media_url,post_visibility,created_at,comments_enabled").in("id",ids).is("group_id",null);
    if(postError){notify("Saved posts could not load: "+postError.message);return;}
    const ordered=(rows??[]).sort((a:any,b:any)=>ids.indexOf(a.id)-ids.indexOf(b.id));
    const authorIds=[...new Set(ordered.map((p:any)=>p.author_id))];
    const [{data:profiles},{data:reactions},{data:comments}]=await Promise.all([
      authorIds.length?supabase.from("tc_chat_profiles").select("user_id,display_name,avatar_url").in("user_id",authorIds):Promise.resolve({data:[] as any[]}),
      supabase.from("tc_social_post_reactions").select("post_id,user_id").in("post_id",ids).eq("reaction","like"),
      supabase.from("tc_social_post_comments").select("post_id").in("post_id",ids)
    ]);
    const profileMap=new Map((profiles??[]).map((p:any)=>[p.user_id,p]));
    setSavedPosts(ordered.map((p:any)=>{const pr=profileMap.get(p.author_id) as any;return {...p,name:pr?.display_name||"TC NOVA Member",avatar_url:pr?.avatar_url??null,likes:(reactions??[]).filter((r:any)=>r.post_id===p.id).length,comments:(comments??[]).filter((r:any)=>r.post_id===p.id).length,liked:(reactions??[]).some((r:any)=>r.post_id===p.id&&r.user_id===user.id)};}));
  },[user?.id]);

  const savePost = async (post:Post) => {
    if(!user){setLoginOpen(true);return;}
    if(savedPostIds.includes(post.id)){
      const {error}=await supabase.from("tc_social_saved_posts").delete().eq("user_id",user.id).eq("post_id",post.id);
      if(error){notify("Could not remove saved post: "+error.message);return;}
      setSavedPostIds(v=>v.filter(id=>id!==post.id));setSavedPosts(v=>v.filter(p=>p.id!==post.id));notify("Removed from Saved.");
    }else{
      const {error}=await supabase.from("tc_social_saved_posts").insert({user_id:user.id,post_id:post.id});
      if(error){notify("Could not save post: "+error.message);return;}
      setSavedPostIds(v=>[...v,post.id]);notify("Post saved.");
    }
  };

  const hidePost = (post:Post) => {setHiddenPostIds(v=>v.includes(post.id)?v:[...v,post.id]);setOpenPostMenu(null);notify("Post hidden from your feed.");};
  const deletePost = async (post:Post) => {
    if(!user||post.author_id!==user.id)return;
    if(!window.confirm("Delete this post permanently?"))return;
    const {error}=await supabase.from("tc_social_posts").delete().eq("id",post.id).eq("author_id",user.id);
    if(error){notify("Post could not be deleted: "+error.message);return;}
    setPosts(v=>v.filter(p=>p.id!==post.id));setSavedPosts(v=>v.filter(p=>p.id!==post.id));notify("Post deleted.");
  };
  const submitPostReport = async (event:FormEvent) => {
    event.preventDefault();if(!user||!reportingPost)return;
    const {error}=await supabase.from("tc_chat_reports").insert({reporter_id:user.id,reported_user_id:reportingPost.author_id,target_type:"post",target_id:reportingPost.id,reason:reportReason,status:"open"});
    if(error){notify("Report could not be sent: "+error.message);return;}
    setReportingPost(null);notify("Report sent to the moderation team.");
  };
  const blockMember = async (memberId:string) => {
    if(!user||memberId===user.id)return;
    const {error}=await supabase.from("tc_chat_blocks").insert({blocker_id:user.id,blocked_id:memberId});
    if(error){notify("Member could not be blocked: "+error.message);return;}
    setPosts(v=>v.filter(p=>p.author_id!==memberId));setOpenPostMenu(null);notify("Member blocked. Their content is hidden from this feed.");
  };
  const loadBlockedMembers = useCallback(async () => {
    if(!user){setBlockedMembers([]);return;}
    const {data,error}=await supabase.from("tc_chat_blocks").select("blocked_id").eq("blocker_id",user.id);
    if(error){notify("Blocked list could not load: "+error.message);return;}
    const ids=(data??[]).map((r:any)=>r.blocked_id);
    if(!ids.length){setBlockedMembers([]);return;}
    const {data:profiles}=await supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id",ids);
    const names=new Map((profiles??[]).map((p:any)=>[p.user_id,p.display_name||"TC NOVA Member"]));
    setBlockedMembers(ids.map((id:string)=>({id,name:(names.get(id) as string)||"TC NOVA Member"})));
  },[user?.id]);
  const unblockMember = async (memberId:string) => {
    if(!user)return;
    const {error}=await supabase.from("tc_chat_blocks").delete().eq("blocker_id",user.id).eq("blocked_id",memberId);
    if(error){notify("Could not unblock member: "+error.message);return;}
    await loadBlockedMembers();notify("Member unblocked.");
  };

  const loadPages = useCallback(async () => {
    setPagesLoading(true);
    const [{data:rows,error},membership]=await Promise.all([
      supabase.from("tc_social_pages").select("id,owner_id,name,username,category,about,website").order("created_at",{ascending:false}).limit(60),
      user?supabase.from("tc_social_page_members").select("page_id,role").eq("user_id",user.id):Promise.resolve({data:[] as any[]})
    ]);
    if(error)notify("Pages could not load: "+error.message);
    const roleMap=new Map((membership.data??[]).map((m:any)=>[m.page_id,m.role]));
    setPages((rows??[]).map((p:any)=>({...p,my_role:roleMap.get(p.id)})));
    setPagesLoading(false);
  },[user?.id]);
  const loadPagePosts=useCallback(async(page:SocialPage)=>{
    setPagePostsLoading(true);
    const {data,error}=await supabase.from("tc_social_posts").select("id,author_id,body,media_url,post_visibility,created_at,comments_enabled").eq("page_id",page.id).order("created_at",{ascending:false}).limit(40);
    if(error){notify("Page posts could not load: "+error.message);setPagePosts([]);setPagePostsLoading(false);return;}
    const rows=data??[];const ids=[...new Set(rows.map((p:any)=>p.author_id))];const postIds=rows.map((p:any)=>p.id);
    const [{data:profiles},{data:reactions},{data:comments}]=await Promise.all([
      ids.length?supabase.from("tc_chat_profiles").select("user_id,display_name,avatar_url").in("user_id",ids):Promise.resolve({data:[] as any[]}),
      postIds.length?supabase.from("tc_social_post_reactions").select("post_id,user_id").in("post_id",postIds).eq("reaction","like"):Promise.resolve({data:[] as any[]}),
      postIds.length?supabase.from("tc_social_post_comments").select("post_id").in("post_id",postIds):Promise.resolve({data:[] as any[]})
    ]);
    const map=new Map((profiles??[]).map((p:any)=>[p.user_id,p]));
    setPagePosts(rows.map((p:any)=>{const pr=map.get(p.author_id) as any;return {...p,name:pr?.display_name||"TC NOVA Member",avatar_url:pr?.avatar_url??null,likes:(reactions??[]).filter((r:any)=>r.post_id===p.id).length,comments:(comments??[]).filter((r:any)=>r.post_id===p.id).length,liked:(reactions??[]).some((r:any)=>r.post_id===p.id&&r.user_id===user?.id)};}));
    setPagePostsLoading(false);
  },[user?.id]);
  const publishPagePost=async(event:FormEvent)=>{
    event.preventDefault();if(!user||!selectedPage||!pagePostDraft.trim())return;
    setBusy(true);const {error}=await supabase.from("tc_social_posts").insert({author_id:user.id,page_id:selectedPage.id,body:pagePostDraft.trim(),post_visibility:"public",comments_enabled:true});
    setBusy(false);if(error){notify("Page post could not be published: "+error.message);return;}
    setPagePostDraft("");await loadPagePosts(selectedPage);notify("Page post published.");
  };
  useEffect(()=>{if(section==="Pages"&&selectedPage)void loadPagePosts(selectedPage);else setPagePosts([]);},[section,selectedPage?.id,loadPagePosts]);

  const createPage = async (event:FormEvent) => {
    event.preventDefault();if(!user){setLoginOpen(true);return;}
    const username=pageUsername.trim().toLowerCase().replace(/^@/,"");
    if(!pageName.trim()||!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)){notify("Enter a page name and a username with at least 3 letters or numbers.");return;}
    setBusy(true);
    const {data,error}=await supabase.from("tc_social_pages").insert({owner_id:user.id,name:pageName.trim(),username,category:pageCategory,about:pageAbout.trim()}).select("id,owner_id,name,username,category,about,website").single();
    if(error||!data){setBusy(false);notify("Page could not be created: "+(error?.message||"Try again."));return;}
    const {error:memberError}=await supabase.from("tc_social_page_members").insert({page_id:data.id,user_id:user.id,role:"owner"});
    setBusy(false);
    if(memberError){notify("Page created, but owner membership needs attention: "+memberError.message);}
    setPageName("");setPageUsername("");setPageAbout("");setPageCreateOpen(false);await loadPages();notify("Your Page is ready.");
  };
  const togglePageFollow = async (page:SocialPage) => {
    if(!user){setLoginOpen(true);return;}
    if(page.my_role==="owner"||page.my_role==="admin"||page.my_role==="editor")return;
    if(page.my_role==="follower"){
      const {error}=await supabase.from("tc_social_page_members").delete().eq("page_id",page.id).eq("user_id",user.id);
      if(error){notify("Could not unfollow Page: "+error.message);return;}
    }else{
      const {error}=await supabase.from("tc_social_page_members").insert({page_id:page.id,user_id:user.id,role:"follower"});
      if(error){notify("Could not follow Page: "+error.message);return;}
    }
    await loadPages();
  };

  const loadEvents = useCallback(async () => {
    setEventsLoading(true);
    const since=new Date(Date.now()-86400000).toISOString();
    const [{data:visibleRows,error},invitesResult]=await Promise.all([
      supabase.from("tc_social_events").select("id,host_id,title,description,location,starts_at,ends_at,visibility").gte("starts_at",since).order("starts_at",{ascending:true}).limit(80),
      user?supabase.from("tc_social_event_invites").select("id,event_id,status,inviter_id").eq("invitee_id",user.id).eq("status","pending").limit(80):Promise.resolve({data:[] as any[],error:null})
    ]);
    if(error)notify("Events could not load: "+error.message);
    let rows=visibleRows??[];
    const pendingInvites=invitesResult.data??[];
    const missingIds=pendingInvites.map((i:any)=>i.event_id).filter((id:string)=>!rows.some((e:any)=>e.id===id));
    if(missingIds.length){const {data:invitedEvents}=await supabase.from("tc_social_events").select("id,host_id,title,description,location,starts_at,ends_at,visibility").in("id",missingIds);rows=[...rows,...(invitedEvents??[])];}
    const eventIds=rows.map((e:any)=>e.id);
    const [responses,profiles]=await Promise.all([
      user&&eventIds.length?supabase.from("tc_social_event_responses").select("event_id,response").eq("user_id",user.id).in("event_id",eventIds):Promise.resolve({data:[] as any[]}),
      pendingInvites.length?supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id",pendingInvites.map((i:any)=>i.inviter_id)):Promise.resolve({data:[] as any[]})
    ]);
    const responseMap=new Map((responses.data??[]).map((r:any)=>[r.event_id,r.response]));
    const inviteMap=new Map(pendingInvites.map((i:any)=>[i.event_id,i]));
    const inviterNames=new Map((profiles.data??[]).map((p:any)=>[p.user_id,p.display_name||"TC NOVA member"]));
    setEvents(rows.sort((a:any,b:any)=>new Date(a.starts_at).getTime()-new Date(b.starts_at).getTime()).map((e:any)=>{
      const invite=inviteMap.get(e.id) as any;
      return {...e,my_response:responseMap.get(e.id),my_invite_id:invite?.id,my_invite_status:invite?.status,inviter_id:invite?.inviter_id,inviter_name:invite?inviterNames.get(invite.inviter_id):undefined};
    }));
    setEventsLoading(false);
  },[user?.id]);
  const createEvent = async (event:FormEvent) => {
    event.preventDefault();if(!user){setLoginOpen(true);return;}
    if(!eventTitle.trim()||!eventStartsAt){notify("Enter an event title and start time.");return;}
    setBusy(true);
    const {error}=await supabase.from("tc_social_events").insert({host_id:user.id,title:eventTitle.trim(),description:eventDescription.trim(),location:eventLocation.trim(),starts_at:new Date(eventStartsAt).toISOString(),visibility:eventVisibility});
    setBusy(false);if(error){notify("Event could not be created: "+error.message);return;}
    setEventTitle("");setEventDescription("");setEventLocation("");setEventStartsAt("");setEventCreateOpen(false);await loadEvents();notify("Event created.");
  };
  const respondToEvent = async (eventId:string,response:string) => {
    if(!user){setLoginOpen(true);return;}
    const {error}=await supabase.from("tc_social_event_responses").upsert({event_id:eventId,user_id:user.id,response,updated_at:new Date().toISOString()},{onConflict:"event_id,user_id"});
    if(error){notify("Your event response could not be saved: "+error.message);return;}
    await loadEvents();notify(response==="going"?"You are going.":response==="interested"?"Added to your interested events.":"Response updated.");
  };

  const loadEventManagement=async(eventId:string)=>{
    if(!user)return;setEventManageFor(eventId);
    const [{data:invites,error:inviteError},{data:responses,error:responseError}]=await Promise.all([
      supabase.from("tc_social_event_invites").select("id,invitee_id,status,created_at").eq("event_id",eventId).order("created_at",{ascending:false}),
      supabase.from("tc_social_event_responses").select("user_id,response,updated_at").eq("event_id",eventId).order("updated_at",{ascending:false})
    ]);
    if(inviteError||responseError){notify("Guest list could not load: "+(inviteError?.message||responseError?.message));return;}
    const ids=[...new Set([...(invites??[]).map((x:any)=>x.invitee_id),...(responses??[]).map((x:any)=>x.user_id)])];
    const {data:profiles}=ids.length?await supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id",ids):{data:[] as any[]};
    const names=new Map((profiles??[]).map((p:any)=>[p.user_id,p.display_name||"TC NOVA member"]));
    setEventInviteRows((invites??[]).map((x:any)=>({...x,invitee_name:names.get(x.invitee_id)||"TC NOVA member"})));
    setEventRsvpRows((responses??[]).map((x:any)=>({...x,display_name:names.get(x.user_id)||"TC NOVA member"})));
  };
  const inviteFriendToEvent=async(eventId:string,friendId:string)=>{
    if(!user){setLoginOpen(true);return;}
    const {error}=await supabase.from("tc_social_event_invites").insert({event_id:eventId,inviter_id:user.id,invitee_id:friendId});
    if(error){notify(error.code==="23505"?"This friend has already been invited.":"Invitation could not be sent: "+error.message);return;}
    notify("Event invitation sent.");await loadEventManagement(eventId);
  };
  const respondToEventInvite=async(inviteId:string,eventId:string,response:"accepted"|"declined")=>{
    if(!user)return;
    const {error}=await supabase.from("tc_social_event_invites").update({status:response,updated_at:new Date().toISOString()}).eq("id",inviteId).eq("invitee_id",user.id);
    if(error){notify("Invitation response could not be saved: "+error.message);return;}
    if(response==="accepted")await supabase.from("tc_social_event_responses").upsert({event_id:eventId,user_id:user.id,response:"going",updated_at:new Date().toISOString()},{onConflict:"event_id,user_id"});
    notify(response==="accepted"?"Invitation accepted — you are going.":"Invitation declined.");await loadEvents();
  };

  const loadLiveRooms=useCallback(async()=>{
    setLiveLoading(true);
    const {data,error}=await supabase.from("tc_social_live_rooms").select("id,host_id,title,topic,room_visibility,status,scheduled_at").in("status",["scheduled","live"]).order("scheduled_at",{ascending:true}).limit(50);
    if(error){notify("Live rooms could not load: "+error.message);setLiveRooms([]);setLiveLoading(false);return;}
    const rows=data??[];const ids=[...new Set(rows.map((r:any)=>r.host_id))];
    const [{data:profiles},{data:mineRows}]=await Promise.all([
      ids.length?supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id",ids):Promise.resolve({data:[] as any[]}),
      user&&rows.length?supabase.from("tc_social_live_room_participants").select("room_id,status").eq("user_id",user.id).in("room_id",rows.map((r:any)=>r.id)):Promise.resolve({data:[] as any[]})
    ]);
    const names=new Map((profiles??[]).map((p:any)=>[p.user_id,p.display_name||"TC NOVA Member"]));const status=new Map((mineRows??[]).map((p:any)=>[p.room_id,p.status]));
    setLiveRooms(rows.map((r:any)=>({...r,host_name:(names.get(r.host_id) as string)||"TC NOVA Member",my_status:status.get(r.id)})));
    setLiveLoading(false);
  },[user?.id]);
  const createLiveRoom=async(event:FormEvent)=>{
    event.preventDefault();if(!user){setLoginOpen(true);return;}if(liveTitle.trim().length<3){notify("Enter a live room title.");return;}
    const {error}=await supabase.from("tc_social_live_rooms").insert({host_id:user.id,title:liveTitle.trim(),topic:liveTopic.trim()||"Community discussion",room_visibility:liveVisibility,status:"scheduled",scheduled_at:liveScheduledAt?new Date(liveScheduledAt).toISOString():null});
    if(error){notify("Live room could not be scheduled: "+error.message);return;}
    setLiveTitle("");setLiveScheduledAt("");setLiveCreateOpen(false);await loadLiveRooms();notify("Live room scheduled. Broadcasting remains disabled until the media provider is connected.");
  };
  const requestLiveRoom=async(roomId:string)=>{
    if(!user){setLoginOpen(true);return;}
    const {data,error}=await supabase.rpc("tc_social_live_request_join",{p_room_id:roomId});
    if(error){notify("Join request failed: "+error.message);return;}
    await loadLiveRooms();notify(data==="approved"?"Your place is approved. The video stream is not connected yet.":"Join request sent to the host.");
  };
  const loadLiveRequests=async(roomId:string)=>{
    if(!user)return;const {data,error}=await supabase.rpc("tc_social_live_list_requests",{p_room_id:roomId});
    if(error){notify("Join requests could not load: "+error.message);return;}
    setLiveRequests((data??[]) as any[]);setLiveRequestsFor(roomId);
  };
  const decideLiveRequest=async(roomId:string,participantId:string,decision:"approved"|"rejected")=>{
    const {error}=await supabase.rpc("tc_social_live_decide_request",{p_room_id:roomId,p_participant_id:participantId,p_decision:decision});
    if(error){notify("Could not update join request: "+error.message);return;}
    await loadLiveRequests(roomId);await loadLiveRooms();notify(decision==="approved"?"Member approved.":"Join request declined.");
  };
  const cancelLiveRoom=async(roomId:string)=>{
    if(!user)return;const {error}=await supabase.from("tc_social_live_rooms").update({status:"cancelled",ended_at:new Date().toISOString()}).eq("id",roomId).eq("host_id",user.id);
    if(error){notify("Live room could not be cancelled: "+error.message);return;}
    setLiveRequests([]);setLiveRequestsFor(null);await loadLiveRooms();notify("Live room cancelled.");
  };
  useEffect(()=>{if(section==="Live")void loadLiveRooms();},[section,loadLiveRooms]);

  const loadMemories=useCallback(async()=>{
    if(!user){setMemories([]);return;}
    setMemoriesLoading(true);
    const {data,error}=await supabase.from("tc_social_posts").select("id,author_id,body,media_url,post_visibility,created_at,comments_enabled").eq("author_id",user.id).is("group_id",null).is("page_id",null).order("created_at",{ascending:false}).limit(120);
    if(error){notify("Memories could not load: "+error.message);setMemories([]);setMemoriesLoading(false);return;}
    const today=new Date();const rows=(data??[]).filter((p:any)=>{const d=new Date(p.created_at);return d.getFullYear()<today.getFullYear()&&d.getMonth()===today.getMonth()&&d.getDate()===today.getDate();});
    setMemories(rows.map((p:any)=>({...p,name:displayName,avatar_url:profile.avatar_url||null,likes:0,comments:0,liked:false})));
    setMemoriesLoading(false);
  },[user?.id,displayName,profile.avatar_url]);
  useEffect(()=>{if(section==="Memories")void loadMemories();},[section,loadMemories]);

  const loadListings=useCallback(async()=>{
    setListingsLoading(true);
    const {data,error}=await supabase.from("tc_social_marketplace_listings").select("id,seller_id,title,description,category,price_inr,condition,location,image_url,status").in("status",user?["active","pending_review"]:["active"]).order("created_at",{ascending:false}).limit(80);
    if(error){notify("Marketplace could not load: "+error.message);setListings([]);setListingsLoading(false);return;}
    const rows=data??[];const ids=[...new Set(rows.map((x:any)=>x.seller_id))];
    const {data:profiles}=ids.length?await supabase.from("tc_chat_profiles").select("user_id,display_name").in("user_id",ids):{data:[] as any[]};
    const names=new Map((profiles??[]).map((p:any)=>[p.user_id,p.display_name||"TC NOVA Member"]));
    setListings(rows.map((x:any)=>({...x,seller_name:(names.get(x.seller_id) as string)||"TC NOVA Member"})));
    setListingsLoading(false);
  },[user?.id]);
  const createListing=async(event:FormEvent)=>{
    event.preventDefault();if(!user){setLoginOpen(true);return;}
    const price=Number(listingPrice);if(!listingTitle.trim()||listingDescription.trim().length<10||!Number.isFinite(price)||price<0){notify("Enter a valid title, description and price.");return;}
    setBusy(true);let imageUrl:string|null=null;let objectPath:string|null=null;
    if(listingPhoto){
      if(!["image/jpeg","image/png","image/webp","image/avif"].includes(listingPhoto.type)||listingPhoto.size>8*1024*1024){setBusy(false);notify("Listing photo must be JPG, PNG, WEBP or AVIF and no larger than 8 MB.");return;}
      const ext=listingPhoto.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";objectPath=user.id+"/"+crypto.randomUUID()+"."+ext;
      const {error:uploadError}=await supabase.storage.from("tc-community-photos").upload(objectPath,listingPhoto,{contentType:listingPhoto.type,upsert:false});
      if(uploadError){setBusy(false);notify("Listing photo upload failed: "+uploadError.message);return;}
      const {data:signed,error:signedError}=await supabase.storage.from("tc-community-photos").createSignedUrl(objectPath,60*60*24*365);
      if(signedError||!signed?.signedUrl){await supabase.storage.from("tc-community-photos").remove([objectPath]);setBusy(false);notify("Listing photo preview could not be created.");return;}
      imageUrl=signed.signedUrl;
    }
    const {data,error}=await supabase.from("tc_social_marketplace_listings").insert({seller_id:user.id,title:listingTitle.trim(),description:listingDescription.trim(),category:listingCategory,price_inr:price,condition:listingCondition,location:listingLocation.trim(),image_url:imageUrl,status:"pending_review"}).select("id").single();
    if(error||!data){if(objectPath)await supabase.storage.from("tc-community-photos").remove([objectPath]);setBusy(false);notify("Listing could not be submitted: "+(error?.message||"Try again."));return;}
    if(objectPath){const {error:mediaError}=await supabase.from("tc_social_media").insert({owner_id:user.id,bucket_id:"tc-community-photos",object_path:objectPath,media_kind:"post_photo",visibility:"public",context_id:data.id});if(mediaError){await supabase.from("tc_social_marketplace_listings").delete().eq("id",data.id);await supabase.storage.from("tc-community-photos").remove([objectPath]);setBusy(false);notify("Listing photo could not be attached: "+mediaError.message);return;}}
    setBusy(false);setListingTitle("");setListingDescription("");setListingLocation("");setListingPrice("0");setListingPhoto(null);setListingCreateOpen(false);await loadListings();notify("Listing submitted for Super Admin review. It will appear publicly after approval.");
  };
  const reportListing=async(listing:MarketplaceListing)=>{
    if(!user){setLoginOpen(true);return;}
    const reason=window.prompt("Why are you reporting this listing?","Potential scam or misleading listing");
    if(!reason||reason.trim().length<3)return;
    const {error}=await supabase.from("tc_chat_reports").insert({reporter_id:user.id,reported_user_id:listing.seller_id,target_type:"marketplace_listing",target_id:listing.id,reason:reason.trim().slice(0,1000),status:"open"});
    if(error)notify("Listing report could not be sent: "+error.message);else notify("Listing reported to the moderation team.");
  };
  const moderateListing=async(listing:MarketplaceListing,approve:boolean)=>{
    if(!isSuperAdmin)return;
    const {error}=await supabase.from("tc_social_marketplace_listings").update({status:approve?"active":"rejected",moderation_note:approve?null:"Rejected by Super Admin",updated_at:new Date().toISOString()}).eq("id",listing.id);
    if(error){notify("Moderation update failed: "+error.message);return;}
    setMarketplaceQueue(v=>v.filter(x=>x.id!==listing.id));await loadListings();notify(approve?"Listing approved and published.":"Listing rejected.");
  };
  useEffect(()=>{if(section==="Marketplace")void loadListings();},[section,loadListings]);

  const loadStories = useCallback(async () => {
    const {data,error}=await supabase.from("tc_social_stories").select("id,author_id,media_url,caption,expires_at").gt("expires_at",new Date().toISOString()).order("created_at",{ascending:false}).limit(60);
    if(error){notify("Stories could not load: "+error.message);setStories([]);return;}
    const rows=data??[];const ids=[...new Set(rows.map((s:any)=>s.author_id))];
    const {data:profiles}=ids.length?await supabase.from("tc_chat_profiles").select("user_id,display_name,avatar_url").in("user_id",ids):{data:[] as any[]};
    const profileMap=new Map((profiles??[]).map((p:any)=>[p.user_id,p]));
    setStories(rows.map((s:any)=>{const p=profileMap.get(s.author_id) as any;return {...s,author_name:p?.display_name||"TC NOVA Member",avatar_url:p?.avatar_url??null};}));
  },[]);
  const uploadStoryPhoto = async (file:File) => {
    if(!user){setLoginOpen(true);return;}
    if(!["image/jpeg","image/png","image/webp","image/avif"].includes(file.type)){notify("Choose a JPG, PNG, WEBP or AVIF image.");return;}
    if(file.size>8*1024*1024){notify("Story photo must be 8 MB or smaller.");return;}
    setStorySaving(true);
    const bucket="tc-community-photos";const ext=file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g,"")||"jpg";
    const path=user.id+"/"+crypto.randomUUID()+"."+ext;
    const {error:uploadError}=await supabase.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false});
    if(uploadError){setStorySaving(false);notify("Story upload failed: "+uploadError.message);return;}
    const {error:mediaError}=await supabase.from("tc_social_media").insert({owner_id:user.id,bucket_id:bucket,object_path:path,media_kind:"post_photo",visibility:storyVisibility,context_id:null});
    if(mediaError){await supabase.storage.from(bucket).remove([path]);setStorySaving(false);notify("Story photo could not be attached: "+mediaError.message);return;}
    const {data:signed,error:signedError}=await supabase.storage.from(bucket).createSignedUrl(path,60*60*24*365);
    if(signedError||!signed?.signedUrl){setStorySaving(false);notify("Story photo uploaded but preview failed.");return;}
    const {error}=await supabase.from("tc_social_stories").insert({author_id:user.id,media_url:signed.signedUrl,caption:storyCaption.trim(),visibility:storyVisibility,expires_at:new Date(Date.now()+86400000).toISOString()});
    setStorySaving(false);if(error){notify("Story could not be published: "+error.message);return;}
    setStoryCaption("");await loadStories();notify("Your photo story is live for 24 hours.");
  };
  useEffect(()=>{if(user)void loadSavedPosts();else{setSavedPosts([]);setSavedPostIds([]);}},[user?.id,loadSavedPosts]);
  useEffect(()=>{if(section==="Pages")void loadPages();},[section,loadPages]);
  useEffect(()=>{if(section==="Events")void loadEvents();},[section,loadEvents]);
  useEffect(()=>{if(section==="Home")void loadStories();},[section,loadStories]);
  useEffect(()=>{if(user&&section==="Settings")void loadBlockedMembers();},[user?.id,section,loadBlockedMembers]);

  const markNoticeRead = async (notice: Notice) => {
    if (!user) return;
    if (notice.kind === "system") {
      const { error } = await supabase.from("tc_notifications").update({ is_read: true, read_at: new Date().toISOString() }).eq("id", notice.id).eq("user_id", user.id);
      if (error) notify("Could not update notification: " + error.message);
      await loadNotifications();
    } else if (notice.kind === "friend") {
      setSection("Friends");
    } else if (notice.kind === "event") {
      setSection("Events");
      await loadEvents();
    } else if (notice.thread_id) {
      const thread = threads.find(t => t.id === notice.thread_id);
      if (thread) await openConversation(thread);
      setSection("Messages");
    }
  };

  useEffect(() => {
    if (!user) return;
    void loadFriends();
    const channel = supabase.channel("tc-nova-friends-" + user.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "tc_chat_friend_requests", filter: "sender_id=eq." + user.id }, () => { void loadFriends(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "tc_chat_friend_requests", filter: "receiver_id=eq." + user.id }, () => { void loadFriends(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id, loadFriends]);

  useEffect(() => {
    if (!user) return;
    void loadConversations();
    void loadNotifications();
    const channel = supabase.channel("tc-nova-inbox-" + user.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "tc_chat_messages" }, payload => {
        if ((payload.new as any)?.sender_id !== user.id) {
          void loadConversations();
          void loadNotifications();
          const currentThread = activeThread;
          if (currentThread && currentThread.id === (payload.new as any)?.thread_id) void openConversation(currentThread);
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "tc_notifications", filter: "user_id=eq." + user.id }, () => { void loadNotifications(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "tc_chat_friend_requests", filter: "receiver_id=eq." + user.id }, () => { void loadNotifications(); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [user?.id, loadConversations, loadNotifications, activeThread?.id]);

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
        {nav.filter(n => n.name !== "Super Admin" || isSuperAdmin).map(n => <button key={n.name} className={section === n.name ? "side-link selected" : "side-link"} onClick={() => { setSection(n.name); setMobileMenu(false); }}><span className="side-icon" style={{ background: n.color }}><n.icon size={17}/></span>{n.name}</button>)}
        <div className="sidebar-footer">TC NOVA</div>
      </aside>

      <main className="main-content">
        <div className="page-heading"><div><span className="eyebrow">TC NOVA</span><h1>{currentTitle}</h1></div><button className="outline-btn" onClick={() => setSearch("")}><Globe2 size={16}/> Clear search</button></div>
        {section === "Home" ? <>
          <section className="welcome-card"><div><span className="welcome-tag">WELCOME TO YOUR SPACE</span><h2>Connect. Share. Belong.</h2><p>Posts shared by TC NOVA members.</p></div><div className="welcome-art"><div className="orb orb-one"/><div className="orb orb-two"/><Users size={54}/></div></section>
          <section className="stories-card"><div className="section-head"><h3>Stories</h3><span className="social-count">Photos disappear after 24 hours</span></div>
            <div className="stories-row">
              {user&&<label className="story story-add"><span className="story-art">+</span><b>Add story<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>{const file=e.target.files?.[0];if(file)void uploadStoryPhoto(file);e.currentTarget.value="";}}/></b></label>}
              {stories.filter((s,i,a)=>a.findIndex(x=>x.author_id===s.author_id)===i).map(story=><button className="story" key={story.id} onClick={()=>setActiveStory(story)}><span className="story-art">{story.avatar_url?<img src={story.avatar_url} alt=""/>:story.author_name.slice(0,1).toUpperCase()}</span><b>{story.author_name}</b></button>)}
              {!stories.length&&!user&&<p className="muted">Sign in to share a photo story or view public stories.</p>}
            </div>
            {user&&<div className="story-compose"><input value={storyCaption} onChange={e=>setStoryCaption(e.target.value)} maxLength={300} placeholder="Add a short story caption (optional)"/><select value={storyVisibility} onChange={e=>setStoryVisibility(e.target.value)}><option value="friends">Friends</option><option value="members">Members</option><option value="public">Public</option></select></div>}
          </section>
          <section className="composer card">
            <div className="composer-top"><div className="avatar">{displayName.slice(0, 1).toUpperCase()}</div><button className="composer-input" onClick={() => user ? document.getElementById("post-input")?.focus() : setLoginOpen(true)}>{user ? "What's on your mind?" : "Sign in to share a post"}</button></div>
            {draftPhotoUrl && <div className="draft-photo-preview"><img src={draftPhotoUrl} alt="Selected post photo"/><button type="button" onClick={()=>setDraftPhotoUrl("")} aria-label="Remove photo"><X size={16}/></button></div>}
            <textarea id="post-input" value={draft} onChange={e => setDraft(e.target.value)} placeholder={user ? "Share something with your community..." : "Sign in with your Job Seeker account to post."} disabled={!user}/>
            <div className="composer-bottom"><label className="composer-photo-btn"><Image color="#26a269"/> Photo<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={!user||busy} onChange={e=>{const f=e.target.files?.[0];if(f)void uploadPostPhoto(f);e.currentTarget.value="";}}/></label><button onClick={() => setSection("Live")}><Video color="#e04f68"/> Live</button><button onClick={() => notify("Feeling tags are planned for the next feed update.")}><Smile color="#e5a32a"/> Feeling</button><button className="post-btn" onClick={publish} disabled={busy || (!draft.trim() && !draftPhotoUrl)}><Send size={16}/> Post</button></div>
          </section>
          <div className="feed-tabs"><button className={feedMode === "public" ? "active" : ""} onClick={()=>setFeedMode("public")}>Public feed</button><button className={feedMode === "following" ? "active" : ""} onClick={()=>{if(!user){setLoginOpen(true);return;}setFeedMode("following");}}>Following</button><button onClick={() => refreshFeed(user?.id ?? null)}>Refresh</button></div>
          {loading ? <section className="section-placeholder card"><h2>Loading TC NOVA posts…</h2></section> : visibleFeedPosts.length === 0 ? <section className="section-placeholder card"><h2>{feedMode === "following" ? "No posts from followed members yet" : "No public posts yet"}</h2><p>{feedMode === "following" ? "Follow members from Discover People to see their public posts here." : "New posts from TC NOVA members will appear here."}</p></section> : visibleFeedPosts.map(post => <article className="post card" key={post.id}>
            <div className="post-head"><div className="avatar">{post.avatar_url?<img src={post.avatar_url} alt=""/>:post.name.slice(0,1).toUpperCase()}</div><div className="post-author"><b>{post.name}</b><small>{timeAgo(post.created_at)} · {post.post_visibility==="friends"?"Friends":post.post_visibility==="members"?"Members":"Public"}</small></div><div className="post-menu-wrap"><button className="icon-plain" onClick={()=>setOpenPostMenu(v=>v===post.id?null:post.id)} aria-label="Post options"><MoreHorizontal/></button>{openPostMenu===post.id&&<div className="post-menu"><button onClick={()=>{void savePost(post);setOpenPostMenu(null);}}><Bookmark size={15}/>{savedPostIds.includes(post.id)?"Remove saved":"Save post"}</button><button onClick={()=>hidePost(post)}>Hide post</button>{user&&post.author_id!==user.id&&<><button onClick={()=>{setReportingPost(post);setOpenPostMenu(null);}}>Report post</button><button onClick={()=>void blockMember(post.author_id)}>Block {post.name}</button></>}{user?.id===post.author_id&&<button className="danger-menu" onClick={()=>{setOpenPostMenu(null);void deletePost(post);}}>Delete post</button>}</div>}</div></div>
            <p className="post-text">{post.body}</p>
            {post.media_url && <img className="post-image" src={post.media_url} alt="Community post media" loading="lazy"/>}
            <div className="post-stats"><span>💙 {post.likes} likes</span><span>{post.comments} comments</span></div>
            <div className="post-actions"><button className={post.liked ? "liked" : ""} onClick={() => toggleLike(post)}><ThumbsUp size={18}/> Like</button><button onClick={() => loadComments(post)}><MessageCircle size={18}/> Comment</button><button onClick={() => { void navigator.clipboard?.writeText(location.origin + location.pathname + "?post=" + post.id); notify("Post link copied."); }}><Share2 size={18}/> Share</button><button className={savedPostIds.includes(post.id)?"saved":""} onClick={()=>void savePost(post)}><Bookmark size={18}/> {savedPostIds.includes(post.id)?"Saved":"Save"}</button></div>
          </article>)}
        </> : section === "Friends" ? <div className="social-page">
          {!user ? <section className="section-placeholder card"><h2>Sign in to connect with friends</h2><p>Browse the public feed as a guest. Use your existing Job Seeker account to send or accept friend requests.</p><button className="post-btn" onClick={() => setLoginOpen(true)}>Sign in</button></section> : <>
            <section className="social-card"><div className="social-card-head"><div><h2>Friend Requests</h2><p>Manage incoming and outgoing requests</p></div><button className="outline-btn" onClick={() => loadFriends()}><RefreshCw size={15}/> Refresh</button></div>
              {friendsLoading ? <p className="muted">Loading friend requests…</p> : <>
                <div className="social-subtitle">Incoming</div>
                {friendRequests.filter(r => r.status === "pending" && r.receiver_id === user.id).length ? friendRequests.filter(r => r.status === "pending" && r.receiver_id === user.id).map(r => <div className="social-person" key={r.id}><div className="avatar">{r.other_name.slice(0,1).toUpperCase()}</div><div className="social-person-info"><b>{r.other_name}</b><small>Sent you a friend request</small></div><div className="social-person-actions"><button className="accept-btn" disabled={busy} onClick={() => updateFriendRequest(r,"accepted")}><Check size={14}/> Accept</button><button className="decline-btn" disabled={busy} onClick={() => updateFriendRequest(r,"declined")}>Decline</button></div></div>) : <p className="muted">No incoming requests.</p>}
                <div className="social-subtitle">Sent Requests</div>
                {friendRequests.filter(r => r.status === "pending" && r.sender_id === user.id).length ? friendRequests.filter(r => r.status === "pending" && r.sender_id === user.id).map(r => <div className="social-person" key={r.id}><div className="avatar">{r.other_name.slice(0,1).toUpperCase()}</div><div className="social-person-info"><b>{r.other_name}</b><small>Request sent</small></div><button className="decline-btn" disabled={busy} onClick={() => updateFriendRequest(r,"cancel")}>Cancel</button></div>) : <p className="muted">No sent requests.</p>}
                <div className="social-subtitle">Your Friends</div>
                {friendRequests.filter(r => r.status === "accepted").length ? friendRequests.filter(r => r.status === "accepted").map(r => <div className="social-person" key={r.id}><div className="avatar">{r.other_name.slice(0,1).toUpperCase()}</div><div className="social-person-info"><b>{r.other_name}</b><small>Connected on TC NOVA</small></div><button className="accept-btn" onClick={() => startDirectChat(r.other_id)}><MessageCircle size={14}/> Message</button><button className="decline-btn" onClick={() => updateFriendRequest(r,"remove")}>Remove</button></div>) : <p className="muted">Your accepted friends will appear here.</p>}
              </>}
            </section>
            <section className="social-card"><div className="social-card-head"><div><h2>Discover People</h2><p>Find other public TC NOVA members</p></div><span className="social-count">{members.length} members</span></div>
              {members.filter(m => (m.display_name + " " + (m.bio || "")).toLowerCase().includes(search.toLowerCase())).map(m => {
                const request = friendRequests.find(r => r.other_id === m.user_id);
                return <div className="social-person" key={m.user_id}><div className="avatar">{m.avatar_url ? <img src={m.avatar_url} alt="" /> : m.display_name.slice(0,1).toUpperCase()}</div><div className="social-person-info"><b>{m.display_name}</b><small>{m.bio || "TC NOVA member"}</small></div>
                  {m.allow_profile_follow !== false && <button className={followingIds.includes(m.user_id) ? "outline-btn" : "accept-btn"} disabled={busy} onClick={() => void followProfile(m.user_id)}>{followingIds.includes(m.user_id) ? "Following · Unfollow" : "Follow"}</button>}
                  {request?.status === "accepted" ? <button className="accept-btn" onClick={() => startDirectChat(m.user_id)}><MessageCircle size={14}/> Message</button> : request?.status === "pending" ? <button className="outline-btn" disabled>{request.sender_id === user.id ? "Request sent" : "Respond above"}</button> : <button className="accept-btn" disabled={busy} onClick={() => sendFriendRequest(m.user_id)}><UserPlus size={14}/> Add friend</button>}
                </div>;
              })}
              {!members.length && <p className="muted">No public member profiles available yet.</p>}
            </section>
          </>}
        </div> : section === "Messages" ? <div className="messenger-layout">
          {!user ? <section className="section-placeholder card"><h2>Private Messages</h2><p>Sign in with your existing Job Seeker account to access your conversations.</p><button className="post-btn" onClick={() => setLoginOpen(true)}>Sign in</button></section> : <>
            <section className="social-card chat-list-card"><div className="social-card-head"><div><h2>Messages</h2><p>Your private conversations</p></div><button className="icon-plain" onClick={() => loadConversations()} aria-label="Refresh messages"><RefreshCw size={17}/></button></div>
              {threads.length ? threads.map(t => <button className={"thread-row " + (activeThread?.id === t.id ? "active" : "")} key={t.id} onClick={() => openConversation(t)}><span className="avatar">{t.peer_name.slice(0,1).toUpperCase()}</span><span className="thread-row-info"><b>{t.peer_name}</b><small>{t.preview}</small></span><span className="thread-row-meta">{t.unread > 0 && <i>{t.unread}</i>}</span></button>) : <div className="empty-inline"><MessageCircle size={25}/><b>No conversations yet</b><p>Open Friends and choose Message to start a private chat.</p><button className="outline-btn" onClick={() => setSection("Friends")}>Find friends</button></div>}
            </section>
            <section className="social-card conversation-card"><div className="social-card-head"><div><h2>{activeThread?.peer_name || "Select a conversation"}</h2><p>{activeThread ? "Private text chat · Messages expire after 1 hour" : "Choose a chat from your inbox"}</p></div></div>
              <div className="conversation-messages">{chatLoading ? <p className="muted">Loading messages…</p> : activeThread ? chatMessages.length ? chatMessages.map(m => <div className={"chat-bubble " + (m.sender_id === user.id ? "mine" : "")} key={m.id}><p>{m.message_type === "voice" ? "Voice message" : m.body}</p><small>{timeAgo(m.created_at)}</small></div>) : <div className="empty-inline">Say hello and start the conversation.</div> : <div className="empty-inline"><MessageCircle size={28}/><p>Your private messages appear here.</p></div>}</div>
              {activeThread && <form className="chat-compose" onSubmit={sendChatMessage}><input value={chatDraft} onChange={e => setChatDraft(e.target.value)} placeholder="Write a message…" maxLength={2000}/><button className="post-btn" type="submit" disabled={chatSending || !chatDraft.trim()}><Send size={16}/> Send</button></form>}
            </section>
          </>}
        </div> : section === "Groups" ? <div className="social-page">
          <section className="social-card"><div className="social-card-head"><div><h2>Discover Groups</h2><p>Find communities for careers, exams and shared interests</p></div><div className="social-person-actions"><button className="outline-btn" onClick={()=>loadGroups()}><RefreshCw size={15}/> Refresh</button><button className="post-btn" onClick={()=>user?setGroupCreateOpen(v=>!v):setLoginOpen(true)}><Users size={15}/> Create group</button></div></div>
            {groupCreateOpen&&<form className="group-create-form" onSubmit={createGroup}><label>Group name</label><input value={groupName} onChange={e=>setGroupName(e.target.value)} maxLength={80} placeholder="e.g. Tamil Nadu Government Exam Prep" required/><label>Description</label><textarea value={groupDescription} onChange={e=>setGroupDescription(e.target.value)} maxLength={500} placeholder="What is this group about?"/><label>Group cover photo</label><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>setGroupCoverFile(e.target.files?.[0]??null)}/><small className="muted">Optional JPG, PNG, WEBP or AVIF image · max 8 MB</small><div className="group-form-row"><div><label>Category</label><select value={groupCategory} onChange={e=>setGroupCategory(e.target.value)}><option>Career</option><option>Government Exams</option><option>Private Jobs</option><option>Education</option><option>Technology</option><option>General</option></select></div><div><label>Privacy</label><select value={groupPrivacy} onChange={e=>setGroupPrivacy(e.target.value as "public"|"private")}><option value="public">Public — anyone can join</option><option value="private">Private — approval required</option></select></div></div><div className="group-form-actions"><button type="button" className="outline-btn" onClick={()=>setGroupCreateOpen(false)}>Cancel</button><button type="submit" className="post-btn" disabled={busy||!groupName.trim()}>{busy?"Creating…":"Create group"}</button></div></form>}
            {groupsLoading?<div className="empty-inline">Loading groups…</div>:groups.length?<div className="group-grid">{groups.filter(g=>(g.name+" "+g.description+" "+g.category).toLowerCase().includes(search.toLowerCase())).map(group=><article className="group-tile" key={group.id}><div className="group-cover" style={group.cover_url?{backgroundImage:"linear-gradient(90deg,rgba(25,35,55,.25),rgba(25,35,55,.08)),url("+group.cover_url+")"}:{}}><span>{group.privacy==="private"?"🔒":"🌐"}</span><small>{group.category}</small></div><div className="group-tile-body"><b>{group.name}</b><p>{group.description||"A TC NOVA community group."}</p><small>{group.privacy==="private"?"Private group":"Public group"}{group.my_status==="active"?" · Joined":""}</small><div className="group-tile-actions"><button className="outline-btn" onClick={()=>setSelectedGroup(group)}>View</button>{group.my_status==="active"?<button className="accept-btn" onClick={()=>setSelectedGroup(group)}>Open group</button>:group.my_status==="pending"?<button className="outline-btn" disabled>Request pending</button>:<button className="accept-btn" disabled={busy} onClick={()=>joinGroup(group)}>{group.privacy==="private"?"Request to join":"Join group"}</button>}</div></div></article>)}</div>:<div className="empty-inline"><Users size={28}/><b>No groups yet</b><p>Create the first TC NOVA community group and invite others to join.</p></div>}
          </section>
          {selectedGroup&&<section className="social-card group-detail"><div className="social-card-head"><div><span className="social-subtitle">{selectedGroup.category} · {selectedGroup.privacy==="private"?"Private":"Public"}</span><h2>{selectedGroup.name}</h2><p>{selectedGroup.description||"Welcome to this community."}</p></div><div className="social-person-actions"><button className="outline-btn" onClick={()=>setSelectedGroup(null)}>Back to groups</button>{selectedGroup.my_status==="active"&&selectedGroup.my_role!=="owner"&&selectedGroup.my_role!=="admin"&&<button className="decline-btn" onClick={()=>leaveGroup(selectedGroup)}>Leave</button>}</div></div>
            {selectedGroup.my_status==="active"?<><form className="group-post-form" onSubmit={publishGroupPost}><textarea value={groupPostDraft} onChange={e=>setGroupPostDraft(e.target.value)} maxLength={3000} placeholder="Share something with this group…"/><button className="post-btn" type="submit" disabled={busy||!groupPostDraft.trim()}><Send size={15}/> Post</button></form>
              {(selectedGroup.my_role==="owner"||selectedGroup.my_role==="admin")&&groupRequests.filter(r=>r.group_id===selectedGroup.id).length>0&&<div className="group-requests"><h3>Membership requests</h3>{groupRequests.filter(r=>r.group_id===selectedGroup.id).map(r=><div className="social-person" key={r.id}><div className="social-person-info"><b>{r.member_name}</b><small>Requested {timeAgo(r.created_at)}</small></div><div className="social-person-actions"><button className="accept-btn" disabled={busy} onClick={()=>reviewGroupRequest(r,true)}><Check size={14}/> Approve</button><button className="decline-btn" disabled={busy} onClick={()=>reviewGroupRequest(r,false)}>Decline</button></div></div>)}</div>}
              <div className="social-subtitle">Group posts</div>{groupPostsLoading?<div className="empty-inline">Loading group posts…</div>:groupPosts.length?groupPosts.map(post=><article className="group-post" key={post.id}><div className="post-head"><div className="avatar">{post.name.slice(0,1).toUpperCase()}</div><div className="post-author"><b>{post.name}</b><small>{timeAgo(post.created_at)}</small></div></div><p className="post-text">{post.body}</p></article>):<div className="empty-inline"><MessageCircle size={25}/><b>No posts in this group yet</b><p>Start the conversation with the first post.</p></div>}</>:<div className="empty-inline"><Shield size={27}/><b>{selectedGroup.my_status==="pending"?"Your join request is waiting for approval":"Join this group to view member posts"}</b><p>{selectedGroup.privacy==="private"?"Private group posts are visible only to approved members.":"Become a member to post and join discussions."}</p>{selectedGroup.my_status!=="pending"&&<button className="post-btn" onClick={()=>joinGroup(selectedGroup)} disabled={busy}>Join group</button>}</div>}
          </section>}
        </div> : section === "Notifications" ? <section className="social-card notification-page">
          <div className="social-card-head"><div><h2>Notifications</h2><p>Friend requests, event invitations, messages and account notifications</p></div><button className="outline-btn" onClick={() => loadNotifications()}><RefreshCw size={15}/> Refresh</button></div>
          {!user ? <div className="empty-inline"><Bell size={26}/><p>Sign in to view your personal notifications.</p><button className="post-btn" onClick={() => setLoginOpen(true)}>Sign in</button></div> : noticeLoading ? <p className="muted">Loading notifications…</p> : notices.length ? notices.map(n => <button className="notice-row" key={n.kind + n.id} onClick={() => markNoticeRead(n)}><span className={"notice-icon " + n.kind}>{n.kind === "friend" ? <Users size={18}/> : n.kind === "message" ? <MessageCircle size={18}/> : n.kind === "event" ? <CalendarDays size={18}/> : <Bell size={18}/>}</span><span><b>{n.title}</b><small>{n.body}</small><i>{timeAgo(n.created_at)}</i></span><span className="notice-dot"/></button>) : <div className="empty-inline"><Check size={26}/><b>You're all caught up</b><p>New notifications will appear here.</p></div>}
        </section> : section === "Profile" ? <div className="social-page">
          {!user ? <section className="section-placeholder card"><h2>Your Profile</h2><p>Sign in with your existing Job Seeker account to view and edit your profile.</p><button className="post-btn" onClick={() => setLoginOpen(true)}>Sign in</button></section> : <section className="social-card account-card">
            <div className="social-card-head"><div><h2>Your Profile</h2><p>Manage the information other TC NOVA members can see.</p></div><button className="outline-btn" onClick={() => loadAccountData()}><RefreshCw size={15}/> Refresh</button></div>
            {profileLoading ? <p className="muted">Loading your profile…</p> : <form className="account-form" onSubmit={saveProfile}>
              <div className="profile-preview"><div className="profile-cover" style={profile.cover_url ? {backgroundImage:"linear-gradient(90deg,rgba(35,55,90,.3),rgba(35,55,90,.05)),url("+profile.cover_url+")"} : {}}/><div className="profile-avatar-large">{profile.avatar_url ? <img src={profile.avatar_url} alt="Profile"/> : profile.display_name.slice(0,1).toUpperCase() || "T"}</div><b>{profile.display_name || "Your name"}</b><small>TC NOVA Member · {profile.profile_visibility === "friends" ? "🔒 Locked profile" : profile.profile_visibility === "public" ? "Public profile" : "Members only"}</small><div className="profile-about-preview">{[profile.bio,profile.location,profile.workplace,profile.education,profile.website].filter(Boolean).map((item,i)=><span key={i}>{item}</span>)}</div></div>
              <label>Display name</label><input value={profile.display_name} maxLength={60} onChange={e=>setProfile(v=>({...v,display_name:e.target.value}))} required/>
              <label>About you</label><textarea value={profile.bio} maxLength={300} onChange={e=>setProfile(v=>({...v,bio:e.target.value}))} placeholder="Write a short introduction…"/>
              <label>Profile photo</label>
              <div className="photo-upload-row">{profile.avatar_url ? <img className="account-photo-preview" src={profile.avatar_url} alt="Current profile photo"/> : <span className="account-photo-placeholder">No photo selected</span>}<label className="outline-btn photo-upload-label">Choose photo<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>{const f=e.target.files?.[0];if(f)void uploadProfileImage(f,"avatar");e.currentTarget.value="";}}/></label></div>
              <small className="muted">JPG, PNG, WEBP or AVIF · up to 8 MB</small>
              <label>Cover photo</label>
              <div className="photo-upload-row">{profile.cover_url ? <img className="account-cover-preview" src={profile.cover_url} alt="Current cover photo"/> : <span className="account-photo-placeholder">No cover photo selected</span>}<label className="outline-btn photo-upload-label">Choose cover<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>{const f=e.target.files?.[0];if(f)void uploadProfileImage(f,"cover");e.currentTarget.value="";}}/></label></div>
              <small className="muted">Choose an image from your device.</small>
              <label>Location</label><input value={profile.location} maxLength={100} onChange={e=>setProfile(v=>({...v,location:e.target.value}))} placeholder="City or region"/>
              <label>Workplace</label><input value={profile.workplace} maxLength={120} onChange={e=>setProfile(v=>({...v,workplace:e.target.value}))} placeholder="Where you work"/>
              <label>Education</label><input value={profile.education} maxLength={120} onChange={e=>setProfile(v=>({...v,education:e.target.value}))} placeholder="School, college or qualification"/>
              <label>Website</label><input type="url" value={profile.website} maxLength={200} onChange={e=>setProfile(v=>({...v,website:e.target.value}))} placeholder="https://…"/>
              <label>Who can view your profile?</label><select value={profile.profile_visibility} onChange={e=>setProfile(v=>({...v,profile_visibility:e.target.value}))}><option value="public">Everyone</option><option value="members">TC NOVA members</option><option value="friends">Locked profile — friends only</option></select>
              <label className="account-check"><input type="checkbox" checked={profile.visible} onChange={e=>setProfile(v=>({...v,visible:e.target.checked}))}/> Show my profile in member discovery</label>
              <label className="account-check"><input type="checkbox" checked={profile.allow_profile_follow} onChange={e=>setProfile(v=>({...v,allow_profile_follow:e.target.checked}))}/> Allow members to follow my profile</label>
              <h3>Blocked members</h3><p className="settings-help">Blocked members cannot contact you through supported TC NOVA social actions. You can unblock them here.</p>
              {blockedMembers.length?blockedMembers.map(member=><div className="blocked-member-row" key={member.id}><span>{member.name}</span><button type="button" className="outline-btn" onClick={()=>void unblockMember(member.id)}>Unblock</button></div>):<p className="muted">You have not blocked anyone.</p>}
              <h3>Account security</h3><p className="settings-help">Keep your Job Seeker account password private. Password recovery uses the existing account email.</p><button type="button" className="outline-btn security-action" onClick={()=>void sendPasswordReset()}>Send password reset email</button>
              <h3>Advertising and privacy</h3><p className="settings-help">TC NOVA does not place advertisements inside private messages or private conversations. Any future advertising on public content will be clearly labelled and kept separate from navigation, posts and action buttons.</p>
              <h3>Account access</h3>
              <button className="post-btn" type="submit" disabled={profileSaving}>{profileSaving?"Saving…":"Save profile"}</button>
            </form>}
          </section>}
        </div> : section === "Saved" ? <div className="social-page">
          {!user?<section className="section-placeholder card"><h2>Saved posts</h2><p>Sign in to keep posts you want to revisit.</p><button className="post-btn" onClick={()=>setLoginOpen(true)}>Sign in</button></section>:<section className="social-card"><div className="social-card-head"><div><h2>Saved posts</h2><p>Only you can see the posts you save.</p></div><button className="outline-btn" onClick={()=>void loadSavedPosts()}><RefreshCw size={15}/> Refresh</button></div>{savedPosts.length?savedPosts.map(post=><article className="saved-post-row" key={post.id}><div><b>{post.name}</b><small>{timeAgo(post.created_at)}</small><p>{post.body}</p>{post.media_url&&<img className="saved-post-image" src={post.media_url} alt="Saved post"/>}</div><button className="decline-btn" onClick={()=>void savePost(post)}>Remove</button></article>):<div className="empty-inline"><Bookmark size={28}/><b>No saved posts yet</b><p>Use Save on any feed post to keep it here.</p></div>}</section>}
        </div> : section === "Pages" ? <div className="social-page">
          <section className="social-card"><div className="social-card-head"><div><h2>Pages</h2><p>Discover public organizations, communities and creator pages.</p></div><button className="post-btn" onClick={()=>user?setPageCreateOpen(v=>!v):setLoginOpen(true)}><Flag size={15}/> Create Page</button></div>
            {pageCreateOpen&&<form className="group-create-form" onSubmit={createPage}><label>Page name</label><input value={pageName} onChange={e=>setPageName(e.target.value)} maxLength={80} required placeholder="Organization or community name"/><label>Page username</label><input value={pageUsername} onChange={e=>setPageUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g,""))} maxLength={40} required placeholder="your-page-name"/><small className="muted">Public page address: /pages/@{pageUsername||"username"}</small><label>Category</label><select value={pageCategory} onChange={e=>setPageCategory(e.target.value)}><option>Community</option><option>Education</option><option>Company</option><option>Public figure</option><option>Non-profit</option><option>Creator</option></select><label>About</label><textarea value={pageAbout} onChange={e=>setPageAbout(e.target.value)} maxLength={1000} placeholder="What is this Page about?"/><div className="group-form-actions"><button type="button" className="outline-btn" onClick={()=>setPageCreateOpen(false)}>Cancel</button><button className="post-btn" disabled={busy}>Create Page</button></div></form>}
            {selectedPage?<section className="social-card page-detail"><div className="social-card-head"><div><span className="social-subtitle">{selectedPage.category} · @{selectedPage.username}</span><h2>{selectedPage.name}</h2><p>{selectedPage.about}</p></div><button className="outline-btn" onClick={()=>setSelectedPage(null)}>Back to Pages</button></div>
              {selectedPage.my_role&&["owner","admin","editor"].includes(selectedPage.my_role)&&<form className="group-post-form" onSubmit={publishPagePost}><textarea value={pagePostDraft} onChange={e=>setPagePostDraft(e.target.value)} maxLength={3000} placeholder="Write a post as this Page…"/><button className="post-btn" type="submit" disabled={busy||!pagePostDraft.trim()}><Send size={15}/> Publish</button></form>}
              {pagePostsLoading?<p className="muted">Loading Page posts…</p>:pagePosts.length?pagePosts.map(post=><article className="group-post" key={post.id}><div className="post-author"><b>{selectedPage.name}</b><small>{timeAgo(post.created_at)} · Public Page</small></div><p className="post-text">{post.body}</p>{post.media_url&&<img className="post-image" src={post.media_url} alt="Page post"/>}<div className="post-actions"><button className={post.liked?"liked":""} onClick={()=>void toggleLike(post)}><ThumbsUp size={16}/> Like</button><button onClick={()=>void loadComments(post)}><MessageCircle size={16}/> Comment</button><button onClick={()=>{void navigator.clipboard?.writeText(location.href+"?page="+selectedPage.username);notify("Page link copied.");}}><Share2 size={16}/> Share</button></div></article>):<div className="empty-inline"><Flag size={26}/><b>No Page posts yet</b><p>Follow this Page to keep up with its updates.</p></div>}
            </section>:<>{pagesLoading?<p className="muted">Loading Pages…</p>:pages.length?<div className="page-grid">{pages.map(page=><article className="page-tile" key={page.id}><div className="page-tile-icon"><Flag size={23}/></div><div className="page-tile-body"><b>{page.name}</b><small>@{page.username} · {page.category}</small><p>{page.about||"A public TC NOVA Page."}</p><div className="group-tile-actions"><button className="outline-btn" onClick={()=>setSelectedPage(page)}>View Page</button>{page.my_role==="owner"?<span className="social-count">You manage this Page</span>:<button className={page.my_role==="follower"?"decline-btn":"accept-btn"} onClick={()=>void togglePageFollow(page)}>{page.my_role==="follower"?"Following":"Follow"}</button>}</div></div></article>)}</div>:<div className="empty-inline"><Flag size={28}/><b>No Pages yet</b><p>Create the first organization or community Page.</p></div>}</>}
          </section>
        </div> : section === "Events" ? <div className="social-page">
          <section className="social-card"><div className="social-card-head"><div><h2>Events</h2><p>Create events, invite your community and respond to upcoming events.</p></div><button className="post-btn" onClick={()=>user?setEventCreateOpen(v=>!v):setLoginOpen(true)}><CalendarDays size={15}/> Create event</button></div>
            {eventCreateOpen&&<form className="group-create-form" onSubmit={createEvent}><label>Event title</label><input value={eventTitle} onChange={e=>setEventTitle(e.target.value)} maxLength={120} required/><label>Description</label><textarea value={eventDescription} onChange={e=>setEventDescription(e.target.value)} maxLength={3000}/><label>Location or online meeting details</label><input value={eventLocation} onChange={e=>setEventLocation(e.target.value)} maxLength={240} placeholder="Place or online"/><label>Start date and time</label><input type="datetime-local" value={eventStartsAt} onChange={e=>setEventStartsAt(e.target.value)} required/><label>Who can see this event?</label><select value={eventVisibility} onChange={e=>setEventVisibility(e.target.value)}><option value="public">Public</option><option value="members">Signed-in members</option><option value="friends">Friends</option></select><div className="group-form-actions"><button type="button" className="outline-btn" onClick={()=>setEventCreateOpen(false)}>Cancel</button><button className="post-btn" disabled={busy}>Create event</button></div></form>}
            {eventsLoading?<p className="muted">Loading events…</p>:events.length?<div className="event-list">{events.map(event=><article className="event-tile" key={event.id}><div className="event-date"><b>{new Date(event.starts_at).toLocaleDateString("en-IN",{day:"2-digit"})}</b><small>{new Date(event.starts_at).toLocaleDateString("en-IN",{month:"short"})}</small></div><div className="event-tile-body"><b>{event.title}</b><small>{new Date(event.starts_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"})} · {event.visibility}</small><p>{event.description||"TC NOVA community event"}{event.location?" · "+event.location:""}</p>
              {event.my_invite_id&&<div className="event-invite-banner"><b>You're invited</b><span>Invitation from {(event as any).inviter_name||"a friend"}</span><div className="event-actions"><button className="accept-btn" onClick={()=>void respondToEventInvite(event.my_invite_id!,event.id,"accepted")}>Accept invitation</button><button className="decline-btn" onClick={()=>void respondToEventInvite(event.my_invite_id!,event.id,"declined")}>Decline</button></div></div>}
              <div className="event-actions"><button className={event.my_response==="going"?"accept-btn":"outline-btn"} onClick={()=>void respondToEvent(event.id,"going")}>Going</button><button className={event.my_response==="interested"?"accept-btn":"outline-btn"} onClick={()=>void respondToEvent(event.id,"interested")}>Interested</button>{event.my_response&&<button className="decline-btn" onClick={()=>void respondToEvent(event.id,"not_going")}>Not going</button>}{user?.id===event.host_id&&<button className="outline-btn" onClick={()=>void loadEventManagement(event.id)}>Manage guests & invite</button>}</div>
              {eventManageFor===event.id&&<div className="group-requests"><div className="social-card-head"><h3>Guest management</h3><button className="outline-btn" onClick={()=>setEventManageFor(null)}>Close</button></div><p className="settings-help">Invite accepted friends. Only the event host can send invitations and view the guest list.</p>
                <div className="social-subtitle">Invite friends</div>{friendRequests.filter(r=>r.status==="accepted").length?friendRequests.filter(r=>r.status==="accepted").map(friend=><div className="social-person" key={friend.other_id}><div className="social-person-info"><b>{friend.other_name}</b><small>Friend</small></div><button className="accept-btn" onClick={()=>void inviteFriendToEvent(event.id,friend.other_id)} disabled={eventInviteRows.some(i=>i.invitee_id===friend.other_id)}>Invite</button></div>):<p className="muted">Add friends before inviting people to this event.</p>}
                <div className="social-subtitle">Invitations</div>{eventInviteRows.length?eventInviteRows.map(inv=><div className="social-person" key={inv.id}><div className="social-person-info"><b>{inv.invitee_name}</b><small>{inv.status} · {timeAgo(inv.created_at)}</small></div></div>):<p className="muted">No invitations sent yet.</p>}
                <div className="social-subtitle">Guest responses</div>{eventRsvpRows.length?eventRsvpRows.map(guest=><div className="social-person" key={guest.user_id}><div className="social-person-info"><b>{guest.display_name}</b><small>{guest.response.replace("_"," ")} · {timeAgo(guest.updated_at)}</small></div></div>):<p className="muted">No guest responses yet.</p>}
              </div>}
            </div></article>)}</div>:<div className="empty-inline"><CalendarDays size={28}/><b>No upcoming events</b><p>Create the first community event.</p></div>}
          </section>
        </div> : section === "Gaming" ? <div className="social-page"><section className="social-card"><div className="social-card-head"><div><h2>TC NOVA Career Challenge</h2><p>Play a quick knowledge quiz and test your career awareness.</p></div><Gamepad2 size={24}/></div>{!quizDone?<><div className="quiz-progress"><span>Question {quizIndex+1} of 5</span><span>Score: {quizScore}</span></div><h3>{(["Which Indian body conducts the Civil Services Examination?","What does SSC commonly stand for in Indian recruitment?","Which document usually confirms a government job application submission?","What is the safest place to verify a recruitment notification?","What should you check before submitting an online application?"] as string[])[quizIndex]}</h3><div className="quiz-options">{([[["UPSC","RBI","NTA","SSC"],[0]],[["Staff Selection Commission","State Service Council","Student Selection Centre","Staff Salary Committee"],[0]],[["Application/registration number or receipt","Social media post","Browser history only","A phone screenshot"],[0]],[["Official recruiting department website","Forwarded message","Unknown job portal","Unverified social post"],[0]],[["Eligibility, dates, fee and official instructions","Only the job title","Only the salary","Only the advertisement image"],[0]]] as any[])[quizIndex][0].map((option:string,index:number)=><button key={option} className={quizAnswer===index?"accept-btn":"outline-btn"} onClick={()=>setQuizAnswer(index)}>{option}</button>)}</div><button className="post-btn" disabled={quizAnswer===null} onClick={()=>{if(quizAnswer===0)setQuizScore(v=>v+1);if(quizIndex===4)setQuizDone(true);else setQuizIndex(v=>v+1);setQuizAnswer(null);}}>Submit answer</button></>:<div className="empty-inline"><Gamepad2 size={30}/><h3>Challenge complete</h3><b>Your score: {quizScore} / 5</b><p>This score is shown only in this session and is not stored publicly.</p><button className="post-btn" onClick={()=>{setQuizIndex(0);setQuizScore(0);setQuizAnswer(null);setQuizDone(false);}}>Play again</button></div>}</section></div> : section === "Watch" ? <div className="social-page"><section className="social-card"><div className="social-card-head"><div><h2>TC NOVA Watch</h2><p>Video Network</p></div><span className="feature-state off">OFF · FUTURE</span></div><div className="video-network-disabled"><Video size={38}/><h3>Video Network is being prepared</h3><p>Video uploading and playback are disabled for every member right now. This keeps incomplete media handling, copyright checks and moderation out of the public app.</p><ul className="safety-list"><li>Photo posts and photo stories are available.</li><li>Video upload is disabled for all members.</li><li>No Live replays or saved Live recordings are created.</li><li>Super Admin will be able to enable the Video Network after secure processing, storage limits, reporting and content review are ready.</li></ul><button className="outline-btn" onClick={()=>setSection("Super Admin")}>View Super Admin controls</button></div></section></div> : section === "Live" ? <div className="social-page"><section className="social-card"><div className="social-card-head"><div><h2>Live Rooms</h2><p>Schedule a room, manage access requests and prepare your broadcast.</p></div><button className="post-btn" onClick={()=>user?setLiveCreateOpen(v=>!v):setLoginOpen(true)}><Video size={15}/> Schedule live</button></div>
          <div className="live-provider-notice"><Video size={18}/><div><b>Broadcasting is not enabled yet</b><p>Room scheduling and host approvals work now. Live audio/video broadcasting will be switched on only after the secure media provider and access-token service are configured.</p></div></div>
          {liveCreateOpen&&<form className="group-create-form" onSubmit={createLiveRoom}><label>Room title</label><input value={liveTitle} onChange={e=>setLiveTitle(e.target.value)} maxLength={100} required placeholder="What will this live session be about?"/><label>Topic</label><input value={liveTopic} onChange={e=>setLiveTopic(e.target.value)} maxLength={120}/><label>Who can see the room?</label><select value={liveVisibility} onChange={e=>setLiveVisibility(e.target.value)}><option value="public">Public</option><option value="members">Signed-in members</option><option value="friends">Friends</option><option value="private">Private</option></select><label>Schedule time (optional)</label><input type="datetime-local" value={liveScheduledAt} onChange={e=>setLiveScheduledAt(e.target.value)}/><div className="group-form-actions"><button type="button" className="outline-btn" onClick={()=>setLiveCreateOpen(false)}>Cancel</button><button className="post-btn">Schedule room</button></div></form>}
          {liveLoading?<p className="muted">Loading live rooms…</p>:liveRooms.length?liveRooms.map(room=><article className="live-room-row" key={room.id}><div className="live-room-icon"><Video size={21}/></div><div className="live-room-info"><b>{room.title}</b><small>{room.host_name} · {room.topic}</small><small>{room.scheduled_at?new Date(room.scheduled_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"}):"Time to be announced"} · {room.room_visibility}</small><span className="feature-state off">{room.status==="live"?"LIVE ROOM · STREAM DISABLED":"SCHEDULED"}</span>{room.my_status&&<small>Your access: {room.my_status}</small>}</div><div className="live-room-actions">{room.host_id===user?.id?<><button className="outline-btn" onClick={()=>void loadLiveRequests(room.id)}>Requests</button><button className="decline-btn" onClick={()=>void cancelLiveRoom(room.id)}>Cancel</button></>:<button className="accept-btn" disabled={!user||room.my_status==="requested"||room.my_status==="approved"} onClick={()=>void requestLiveRoom(room.id)}>{room.my_status==="approved"?"Approved":room.my_status==="requested"?"Requested":"Request access"}</button>}</div></article>):<div className="empty-inline"><Video size={28}/><b>No upcoming live rooms</b><p>Schedule a room for your community. The video broadcast connection is still pending.</p></div>}
          {liveRequestsFor&&<div className="group-requests"><div className="social-card-head"><h3>Join requests</h3><button className="outline-btn" onClick={()=>setLiveRequestsFor(null)}>Close</button></div>{liveRequests.length?liveRequests.map(req=><div className="social-person" key={req.participant_id}><div className="social-person-info"><b>{req.display_name}</b><small>{timeAgo(req.requested_at)}</small></div><div className="social-person-actions"><button className="accept-btn" onClick={()=>void decideLiveRequest(liveRequestsFor,req.participant_id,"approved")}>Approve</button><button className="decline-btn" onClick={()=>void decideLiveRequest(liveRequestsFor,req.participant_id,"rejected")}>Decline</button></div></div>):<p className="muted">No pending join requests.</p>}</div>}
        </section></div> : section === "Memories" ? <div className="social-page"><section className="social-card"><div className="social-card-head"><div><h2>Memories</h2><p>Your own public-feed posts from this date in earlier years.</p></div><button className="outline-btn" onClick={()=>void loadMemories()}><RefreshCw size={15}/> Refresh</button></div>{!user?<div className="empty-inline"><CalendarDays size={28}/><b>Sign in to view your memories</b><p>Only your own posts are shown here.</p><button className="post-btn" onClick={()=>setLoginOpen(true)}>Sign in</button></div>:memoriesLoading?<p className="muted">Looking back…</p>:memories.length?memories.map(post=><article className="saved-post-row" key={post.id}><div><b>{post.name}</b><small>{new Date(post.created_at).toLocaleDateString("en-IN",{dateStyle:"long",year:"numeric"})}</small><p>{post.body}</p>{post.media_url&&<img className="saved-post-image" src={post.media_url} alt="Memory"/>}</div></article>):<div className="empty-inline"><CalendarDays size={28}/><b>No memories for today yet</b><p>Earlier posts from this date will appear here in future years.</p></div>}</section></div> : section === "Help & Safety" ? <div className="social-page"><section className="social-card"><div className="social-card-head"><div><h2>Help & Safety Centre</h2><p>Tools to keep your TC NOVA community safe.</p></div><Shield size={22}/></div><h3>Community standards</h3><ul className="safety-list"><li>Be respectful. Harassment, threats, hate and targeted abuse are not allowed.</li><li>Do not post scams, impersonation, deceptive links or repetitive spam.</li><li>Share only photos and content you own or have permission to use.</li><li>Do not post unlawful goods, dangerous products, adult exploitation or prohibited services.</li><li>Do not expose another member’s private contact details or personal information.</li><li>Do not manipulate likes, follows, views or advertising interactions.</li></ul><h3>Report content</h3><p className="settings-help">Use the three-dot menu on a post to report it, hide it, or block the member. Marketplace listings also have a Report option. Reports are sent to the moderation queue.</p><h3>Blocked members</h3>{blockedMembers.length?blockedMembers.map(member=><div className="blocked-member-row" key={member.id}><span>{member.name}</span><button className="outline-btn" onClick={()=>void unblockMember(member.id)}>Unblock</button></div>):<p className="muted">No blocked members found. Sign in to manage your block list.</p>}<h3>Privacy shortcuts</h3><div className="safety-actions"><button className="outline-btn" onClick={()=>setSection("Settings")}>Open Settings & Privacy</button><button className="outline-btn" onClick={()=>setSection("Profile")}>Edit Profile Lock</button></div><p className="settings-help">Private conversations do not display AdSense ads. Any future ads on public pages must be clearly labelled and separate from social controls.</p></section></div> : section === "Marketplace" ? <div className="social-page"><section className="social-card"><div className="social-card-head"><div><h2>Marketplace</h2><p>Community listings · no payments are collected by TC NOVA.</p></div><button className="post-btn" onClick={()=>user?setListingCreateOpen(v=>!v):setLoginOpen(true)}><Store size={15}/> Create listing</button></div>
          {listingCreateOpen&&<form className="group-create-form" onSubmit={createListing}><label>Listing title</label><input value={listingTitle} onChange={e=>setListingTitle(e.target.value)} maxLength={100} required/><label>Description</label><textarea value={listingDescription} onChange={e=>setListingDescription(e.target.value)} maxLength={2000} minLength={10} required/><div className="group-form-row"><div><label>Category</label><select value={listingCategory} onChange={e=>setListingCategory(e.target.value)}><option>Books</option><option>Electronics</option><option>Home and furniture</option><option>Clothing</option><option>Education</option><option>Services</option><option>Other</option></select></div><div><label>Price (₹)</label><input type="number" min="0" max="10000000" step="0.01" value={listingPrice} onChange={e=>setListingPrice(e.target.value)} required/></div></div><div className="group-form-row"><div><label>Condition</label><select value={listingCondition} onChange={e=>setListingCondition(e.target.value)}><option value="new">New</option><option value="like_new">Like new</option><option value="good">Good</option><option value="fair">Fair</option><option value="service">Service</option></select></div><div><label>Location</label><input value={listingLocation} onChange={e=>setListingLocation(e.target.value)} maxLength={160}/></div></div><label>Listing photo (optional)</label><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>setListingPhoto(e.target.files?.[0]??null)}/><p className="settings-help">Restricted or unlawful goods and misleading listings are not allowed. Every new listing stays private until Super Admin review.</p><div className="group-form-actions"><button type="button" className="outline-btn" onClick={()=>setListingCreateOpen(false)}>Cancel</button><button className="post-btn" disabled={busy}>Submit for review</button></div></form>}
          {listingsLoading?<p className="muted">Loading listings…</p>:listings.length?<div className="market-grid">{listings.map(item=><article className="market-tile" key={item.id}>{item.image_url?<img src={item.image_url} alt={item.title}/>:<div className="market-placeholder"><Store size={28}/></div>}<div className="market-tile-body"><small>{item.category} · {item.condition.replace(/_/g," ")}</small><b>{item.title}</b><strong>₹{Number(item.price_inr).toLocaleString("en-IN")}</strong><p>{item.description}</p><small>{item.location||"Location not provided"} · Seller: {item.seller_name}</small>{item.status==="pending_review"?<span className="feature-state off">Pending review</span>:<div className="market-actions"><button className="accept-btn" onClick={()=>item.seller_id===user?.id?notify("This is your listing."):void startDirectChat(item.seller_id)}>Message seller</button><button className="outline-btn" onClick={()=>void reportListing(item)}>Report</button></div>}</div></article>)}</div>:<div className="empty-inline"><Store size={28}/><b>No approved listings yet</b><p>New listings appear here only after moderation.</p></div>}
          </section></div> : section === "Settings" ? <div className="social-page">
          {!user ? <section className="section-placeholder card"><h2>Settings & Privacy</h2><p>Sign in to manage your account privacy and notifications.</p><button className="post-btn" onClick={() => setLoginOpen(true)}>Sign in</button></section> : <section className="social-card account-card">
            <div className="social-card-head"><div><h2>Settings & Privacy</h2><p>Choose who can contact you and what information is visible.</p></div><button className="outline-btn" onClick={() => loadAccountData()}><RefreshCw size={15}/> Refresh</button></div>
            {profileLoading ? <p className="muted">Loading settings…</p> : <form className="account-form" onSubmit={saveSettings}>
              <h3>Account and profile privacy</h3><p className="settings-help">These controls apply to your TC NOVA profile and member interactions.</p>
              <h3>Privacy</h3><label>Profile visibility</label><select value={settings.profile_visibility} onChange={e=>setSettings(v=>({...v,profile_visibility:e.target.value}))}><option value="public">Everyone</option><option value="members">Members only</option><option value="friends">Locked profile — friends only</option></select>
              <label>Who can send friend requests?</label><select value={settings.allow_friend_requests} onChange={e=>setSettings(v=>({...v,allow_friend_requests:e.target.value}))}><option value="everyone">Everyone</option><option value="friends_of_friends">Friends of friends</option><option value="nobody">Nobody</option></select>
              <label>Who can message you?</label><select value={settings.allow_messages} onChange={e=>setSettings(v=>({...v,allow_messages:e.target.value}))}><option value="everyone">Everyone</option><option value="friends">Friends only</option><option value="nobody">Nobody</option></select>
              <h3>Visibility controls</h3>
              {([["show_online_status","Show online status"],["show_last_seen","Show last seen"],["show_profile_photo","Show profile photo"],["allow_group_invites","Allow group invitations"],["allow_search_by_name","Allow people to find me by name"],["mute_unknown_users","Mute messages from unknown users"]] as const).map(([key,label])=><label className="account-check" key={key}><input type="checkbox" checked={settings[key]} onChange={e=>setSettings(v=>({...v,[key]:e.target.checked}))}/>{label}</label>)}
              <h3>Notifications</h3>
              {([["push_notifications","Push notifications"],["email_notifications","Email notifications"]] as const).map(([key,label])=><label className="account-check" key={key}><input type="checkbox" checked={settings[key]} onChange={e=>setSettings(v=>({...v,[key]:e.target.checked}))}/>{label}</label>)}
              <button className="post-btn" type="submit" disabled={profileSaving}>{profileSaving?"Saving…":"Save settings"}</button>
              <button className="decline-btn signout-btn" type="button" onClick={async()=>{await supabase.auth.signOut();setSection("Home");notify("You have signed out.");}}>Sign out</button>
            </form>}
          </section>}
        </div> : section === "Super Admin" ? <section className="social-card account-card">
          {!isSuperAdmin ? <div className="empty-inline"><Shield size={28}/><b>Super Admin access required</b><p>This control panel is available only to authorized TAMILAN CAREERS Super Admin accounts.</p></div> : <>
            <div className="social-card-head"><div><h2>TC NOVA Control Centre</h2><p>Manage feature availability and future rollouts.</p></div><span className="admin-pill">SUPER ADMIN</span></div>
            <div className="admin-feature-row"><div><b>Photo uploads</b><p>Profile pictures, cover photos and community images.</p></div><span className="feature-state on">ON</span></div>
            <div className="admin-feature-row"><div><b>Member video uploads</b><p>Currently OFF for every member. The control will be enabled after video processing, storage limits, reporting and moderation are ready.</p></div><span className="feature-state off">OFF · FUTURE</span></div>
            <div className="admin-feature-row"><div><b>Video Network</b><p>Future video discovery and community area. It will remain hidden until the video upload system is released.</p></div><span className="feature-state off">OFF · FUTURE</span></div>
            <div className="admin-feature-note"><Shield size={18}/> Turning video uploads ON later will make the uploader available to all eligible members. It is intentionally not switchable yet, so no incomplete upload feature is exposed.</div>
            <h3>Marketplace moderation queue</h3>{marketplaceQueue.length?marketplaceQueue.map(item=><div className="admin-feature-row" key={item.id}><div><b>{item.title}</b><p>{item.category} · ₹{Number(item.price_inr).toLocaleString("en-IN")} · {item.seller_name}</p><p>{item.description}</p><div className="social-person-actions"><button className="accept-btn" onClick={()=>void moderateListing(item,true)}>Approve</button><button className="decline-btn" onClick={()=>void moderateListing(item,false)}>Reject</button></div></div><span className="feature-state off">REVIEW</span></div>):<p className="muted">No listings awaiting review.</p>}
            <h3>Feature flag records</h3>{featureFlags.map(flag=><div className="admin-feature-row" key={flag.feature_key}><div><b>{flag.feature_key.replace(/_/g," ")}</b><p>{flag.description}</p></div><span className={flag.enabled?"feature-state on":"feature-state off"}>{flag.enabled?"ON":"OFF"}</span></div>)}
          </>}
        </section> : <section className="section-placeholder card"><div className="placeholder-icon"><Compass size={30}/></div><h2>{section}</h2><p>This area will be connected to its real TC NOVA feature and existing secure data model in the next implementation stage. No sample data or fake actions are shown here.</p><div className="quick-grid">{nav.filter(n => n.name !== section).slice(0, 6).map(n => <button key={n.name} onClick={() => setSection(n.name)}><n.icon size={19}/><span>{n.name}</span></button>)}</div></section>}
      </main>

      <aside className="right-sidebar">
        <section className="right-card"><div className="section-head"><h3>People you may know</h3><button onClick={() => setSection("Friends")}>See all</button></div><p className="muted">Connect with other Job Seekers through the Friends section.</p></section>
        <section className="right-card"><div className="section-head"><h3>TC NOVA</h3><Shield size={18}/></div><p className="muted">Browse public posts as a guest. Sign in to like, comment or publish.</p></section>
        <section className="right-card event-card"><div className="section-head"><h3>Upcoming features</h3><CalendarDays size={18}/></div><b>TC NOVA</b><p>Friends, messaging, groups and live rooms are being connected to existing services.</p><button className="event-btn" onClick={() => setSection("Groups")}>Explore groups</button></section>
        <div className="legal-links">Privacy · Terms · Help<br/>© 2026 TC NOVA</div>
      </aside>
    </div>

    {reportingPost&&<div className="modal-backdrop" onClick={()=>setReportingPost(null)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setReportingPost(null)}><X/></button><h3>Report post</h3><p>Tell the TC NOVA moderation team why this post should be reviewed.</p><form onSubmit={submitPostReport}><label>Reason</label><select value={reportReason} onChange={e=>setReportReason(e.target.value)}><option>Spam or misleading content</option><option>Harassment or bullying</option><option>Hate or abusive content</option><option>Sexual or inappropriate content</option><option>Violence or dangerous activity</option><option>Copyright or impersonation</option><option>Scam or fraud</option><option>Other policy concern</option></select><button className="post-btn" type="submit">Send report</button></form></div></div>}
    {activeStory&&<div className="modal-backdrop story-viewer" onClick={()=>setActiveStory(null)}><div className="story-viewer-card" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setActiveStory(null)}><X/></button><div className="story-viewer-head"><b>{activeStory.author_name}</b><small>Story · expires {new Date(activeStory.expires_at).toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"})}</small></div><img src={activeStory.media_url} alt="Community story"/>{activeStory.caption&&<p>{activeStory.caption}</p>}</div></div>}
    {loginOpen && <div className="modal-backdrop" onClick={() => setLoginOpen(false)}><div className="modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setLoginOpen(false)} aria-label="Close"><X/></button><h3>Sign in to TC NOVA</h3><p>Use your existing TAMILAN CAREERS Job Seeker account. No new registration is required.</p><form onSubmit={signIn}><label>Email address</label><input type="email" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} autoComplete="username" required/><label>Password</label><input type="password" value={loginPassword} onChange={e => setLoginPassword(e.target.value)} autoComplete="current-password" required/><button className="post-btn" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button></form><p className="muted">New accounts are created only through the existing Job Seeker portal.</p></div></div>}

    {commentsFor && <div className="modal-backdrop" onClick={() => setCommentsFor(null)}><div className="modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setCommentsFor(null)}><X/></button><h3>Comments</h3><p className="muted">{commentsFor.body}</p><div className="comments-list">{commentsLoading ? <p>Loading comments…</p> : comments.length ? comments.map(c => <div className="comment-row" key={c.id}><div className="comment-row-head"><b>{c.name}</b><div>{user&&c.author_id!==user.id&&<button type="button" onClick={()=>void reportComment(c)}>Report</button>}{user?.id===c.author_id&&<button type="button" onClick={()=>void deleteComment(c)}>Delete</button>}</div></div><p>{c.body}</p><small>{timeAgo(c.created_at)}</small></div>) : <p>No comments yet. Start the conversation.</p>}</div><form className="comment-input" onSubmit={publishComment}><input value={commentDraft} onChange={e => setCommentDraft(e.target.value)} placeholder={user ? "Write a comment…" : "Sign in to comment"} disabled={!user}/><button type="submit" disabled={busy || !commentDraft.trim()}><Send size={16}/></button></form></div></div>}
    {toast && <div className="toast">{toast}</div>}
    <nav className="mobile-bottom">{nav.slice(0, 5).map(n => <button key={n.name} className={section === n.name ? "active" : ""} onClick={() => setSection(n.name)}><n.icon size={20}/><small>{n.name}</small></button>)}</nav>
  </div>;
}
