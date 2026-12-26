import { useEffect, useMemo, useState } from "react";
import KidsStudio from "./KidsStudio";
import RightsDesk from "./RightsDesk";
import ResearchRadar from "./ResearchRadar";
import ShortsEditor from "./ShortsEditor";
import WanStudio from "./WanStudio";
import { createStory, deleteStory as deleteCloudStory, generateScript, getStories, updateStory, getConnectedAccounts, startSocialConnection, getKaggleConnectionStatus, getProductionJobs, createProductionJob, cancelProductionJob, getMediaAssets, downloadMediaAsset, getPublishReviews, getRightsAssets, createPublishReview, type RightsAsset, approvePublishReview, rejectPublishReview, getYouTubeAnalytics, generateYouTubeMetadata, type YouTubeAnalyticsReport, type ProductionJob, type MediaAsset, type PublishReview } from "./storyApi";
import { Activity, BookOpen, Clapperboard, Film, Headphones, Lightbulb, Plus, Search, Settings, Youtube, Languages, X, Pencil, Trash2, Save, FilePenLine, ShieldCheck, Scissors } from "lucide-react";

type Story = { id: string | number; title: string; language: string; status: string; date: string; script: string; updatedAt: number };
const STORAGE_KEY = "noshaabstudio.stories.v1";
const IDEA_BANK = [
  {category:"Mystery",title:"The Last Train to Mehran",hook:"A railway clerk discovers that a passenger appears on the midnight manifest every night, but no train has stopped at the station for twenty years.",beats:"An unexplained arrival|A clue hidden in an old ledger|A choice that reveals the truth"},
  {category:"Mystery",title:"The Photograph with Two Shadows",hook:"A family finds an old photograph where one person's shadow points in the opposite direction.",beats:"A strange family discovery|A search through forgotten memories|A final revelation"},
  {category:"Mystery",title:"Room 17 Is Not on the Map",hook:"A hotel cleaner keeps receiving requests from a room that does not exist on any floor plan.",beats:"The first impossible request|A pattern in the guest register|The secret behind the missing room"},
  {category:"Drama",title:"A Letter After Twenty Years",hook:"Two childhood friends receive the same undelivered letter decades after they stopped speaking.",beats:"The letter arrives|Two different memories collide|A difficult reconciliation"},
  {category:"Drama",title:"The Shop That Stayed Open",hook:"A small shopkeeper refuses to close during a changing city, quietly helping neighbours through difficult times.",beats:"A changing neighbourhood|A crisis threatens the shop|A community comes together"},
  {category:"Drama",title:"The Promise Under the Neem Tree",hook:"A young person returns home to fulfil a promise made to a grandparent, only to discover the promise has changed many lives.",beats:"The return home|A promise is remembered|A meaningful act of kindness"},
  {category:"Thriller",title:"The Voice Note at 2:13",hook:"A journalist receives a voice note from an unknown number describing an event that has not happened yet.",beats:"The first prediction|A race to verify the message|A twist about the sender"},
  {category:"Thriller",title:"Seven Minutes Offline",hook:"An entire neighbourhood loses internet access for seven minutes, and one resident notices that every digital clock resets to the same time.",beats:"The unexplained outage|A clue in ordinary routines|A race against the next reset"},
  {category:"Thriller",title:"The Empty Seat",hook:"A passenger boards a long-distance bus and finds a seat reserved under their own name, despite never booking a ticket.",beats:"The unexpected reservation|Other passengers know too much|The truth at the final stop"},
  {category:"Inspiration",title:"One More Page",hook:"A student who has nearly given up finds encouragement in a library book filled with handwritten notes from previous readers.",beats:"A difficult setback|An unexpected message|A small step toward a new goal"},
  {category:"Inspiration",title:"The Seed in the Concrete",hook:"A child plants a seed in a cracked pavement and inspires a neglected street to become a shared garden.",beats:"A tiny act begins|Neighbours join in|A lasting change takes root"},
  {category:"Inspiration",title:"The 5 AM Baker",hook:"A baker quietly leaves warm bread outside a neighbour's door every morning, never expecting to learn who needs it most.",beats:"A daily act of kindness|A neighbour's hidden struggle|Kindness passed forward"},
  {category:"Minecraft Adventure",title:"The Village Beneath the Lava",hook:"A young explorer discovers a hidden village beneath a volcanic valley, where every resident is guarding a different piece of an ancient map.",beats:"A dangerous discovery|Three trials to earn the villagers' trust|A race to stop the volcano"},
  {category:"Minecraft Adventure",title:"The Last Guardian of the Frozen Kingdom",hook:"When a mysterious winter spreads across the world, two rival builders must unite to find the guardian who vanished generations ago.",beats:"A kingdom trapped in ice|Clues inside abandoned structures|An unexpected alliance"},
  {category:"Minecraft Adventure",title:"The Monster That Protected the Village",hook:"A village blames a strange creature for nightly damage, until a young inventor discovers it has been protecting them from something worse.",beats:"The village turns against the creature|A hidden threat is uncovered|A brave rescue changes everything"},
  {category:"Survival Challenge",title:"24 Hours in the Impossible Maze",hook:"A team enters a shifting maze where every solved room changes the path behind them and only teamwork can reveal the exit.",beats:"The rules of the maze|A teammate takes a risky shortcut|The final room tests their trust"},
  {category:"Survival Challenge",title:"The Rich Island and the Forgotten Island",hook:"Two groups are stranded on neighbouring islands with very different resources, and must decide whether to compete or cooperate before a storm arrives.",beats:"Two very different starting points|A challenge raises the stakes|A storm forces a surprising choice"},
  {category:"Survival Challenge",title:"Build a Shelter Before the Sky Turns Red",hook:"A group has one day to build a safe shelter in a world where the weather changes every hour.",beats:"The countdown begins|Unexpected material shortages|A final test of the shelter"},
  {category:"Big Challenge",title:"The 100-Door Mystery Challenge",hook:"Contestants face one hundred doors, but every choice changes the rules and the final door hides a twist no one expects.",beats:"The first doors reveal the pattern|A difficult team decision|The final door changes the game"},
  {category:"Big Challenge",title:"Last Team to Leave the Floating City",hook:"A group competes in a floating-city endurance challenge where comfort, teamwork and strategy matter more than strength.",beats:"The challenge and its rules|Alliances begin to shift|A surprising final act of sportsmanship"},
  {category:"Kindness",title:"A Town Gets a Second Chance",hook:"A struggling town receives an unexpected opportunity to rebuild its school, clinic and public spaces, but the residents must choose what matters most.",beats:"Meet the people and their needs|A community plan takes shape|A lasting transformation"},
  {category:"Kindness",title:"The Secret Helper of Street 9",hook:"A mystery donor keeps solving small problems for strangers, until a young reporter discovers the helper needs support too.",beats:"Small anonymous acts|A trail of clues|Kindness becomes a community effort"},
  {category:"Kids Learning",title:"The Rainbow Color Rescue",hook:"When all the colors disappear from a playful town, curious friends learn to identify and mix colors to bring it back to life.",beats:"Meet the missing colors|Learn through sorting and mixing|Restore the rainbow together"},
  {category:"Kids Learning",title:"The Number Train's Ten Stops",hook:"A cheerful train visits ten stations, counting friendly animals and objects at every stop while inviting children to join in.",beats:"Count the first three stops|Discover patterns and groups|Celebrate reaching ten"},
  {category:"Kids Learning",title:"Brush, Wash and Shine",hook:"Two little friends turn their morning routine into a musical adventure, learning handwashing, toothbrushing and getting ready for the day.",beats:"Wake up and get ready|Practice healthy daily habits|Sing through the routine"},
  {category:"Kids Learning",title:"The Feelings Garden",hook:"A garden changes color with each feeling, helping young friends name emotions, listen to one another and find calm ways to respond.",beats:"Recognize different feelings|Practice empathy and sharing|Grow a garden together"},
  {category:"Kids Poems",title:"The Little Star Parade",hook:"A cheerful, original counting rhyme where friendly stars twinkle, march and help children count from one to ten.",beats:"Meet the twinkling stars|Count along with a repeating chorus|Sing a joyful goodnight refrain"},
  {category:"Kids Poems",title:"My Happy Little ABC",hook:"A bright alphabet poem with simple rhymes, friendly animals and a catchy repeat-after-me chorus for preschool children.",beats:"Sing letters A to G|Meet animals through the alphabet|Repeat the full alphabet chorus"},
  {category:"Kids Poems",title:"Five Little Raindrops",hook:"Five playful raindrops bounce through a garden, teaching counting, weather words and kindness in a gentle nursery rhyme.",beats:"Count five raindrops|Explore the garden and nature|Finish with a happy rainbow chorus"},
  {category:"Kids Poems",title:"Brushy Brushy Smile",hook:"A fun morning hygiene poem that helps children remember to brush their teeth, wash their hands and smile.",beats:"Wake up with a cheerful verse|Learn healthy habits with actions|Repeat a catchy clean-and-shine chorus"},
  {category:"Kids Poems",title:"The Colors Around Me",hook:"A musical color poem where children spot red, blue, yellow and green objects in a playful world.",beats:"Discover primary colors|Find colorful things around us|Sing the color chorus together"},
  {category:"Animated Action",title:"Nether Gate: The Last Alliance",hook:"When a portal opens between two rival kingdoms, a young scout must unite unlikely allies before the worlds collide.",beats:"A portal opens and danger spreads|Rival leaders refuse to cooperate|A brave alliance protects both worlds"},
  {category:"Animated Action",title:"The Sky Fortress Ambush",hook:"An airborne fortress appears above a peaceful settlement, and two young defenders uncover the secret behind its arrival.",beats:"The fortress arrives|A hidden message reveals its purpose|A daring rescue in the clouds"},
  {category:"Animated Action",title:"The Chase Across Seven Worlds",hook:"A mysterious energy core passes through seven connected worlds, sending a clever courier on a fast-paced chase with unexpected allies.",beats:"The core is stolen|Each world presents a new obstacle|The final handoff prevents a disaster"},
];
const CATEGORY_IMAGES: Record<string,string> = {
  "Mystery":"https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=900&q=82",
  "Drama":"https://images.unsplash.com/photo-1519608487953-e999c86e7455?auto=format&fit=crop&w=900&q=82",
  "Thriller":"https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=900&q=82",
  "Inspiration":"https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=900&q=82",
  "Minecraft Adventure":"https://images.unsplash.com/photo-1607513746994-51f730a44832?auto=format&fit=crop&w=900&q=82",
  "Survival Challenge":"https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=900&q=82",
  "Big Challenge":"https://images.unsplash.com/photo-1508804185872-d7badad00f7d?auto=format&fit=crop&w=900&q=82",
  "Kindness":"https://images.unsplash.com/photo-1511632765486-a01980e01a18?auto=format&fit=crop&w=900&q=82",
  "Kids Learning":"https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=900&q=82",
  "Kids Poems":"https://images.unsplash.com/photo-1516627145497-ae6968895b74?auto=format&fit=crop&w=900&q=82",
  "Animated Action":"https://images.unsplash.com/photo-1535223289827-42f1e9919769?auto=format&fit=crop&w=900&q=82"
};
const BIBLE_STORY_PRESETS = [
  {category:"Christmas",title:"The Birth of Jesus",book:"Luke",reference:"Luke 2:1-20",summary:"Jesus is born in Bethlehem; the shepherds hear the good news."},
  {category:"Christmas",title:"The Angel Gabriel Visits Mary",book:"Luke",reference:"Luke 1:26-38",summary:"Gabriel announces the birth of Jesus to Mary."},
  {category:"Christmas",title:"Joseph's Dream",book:"Matthew",reference:"Matthew 1:18-25",summary:"Joseph receives the message about Mary's child."},
  {category:"Christmas",title:"The Journey of the Wise Men",book:"Matthew",reference:"Matthew 2:1-12",summary:"The Magi follow the star and visit Jesus."},
  {category:"Christmas",title:"The Flight into Egypt",book:"Matthew",reference:"Matthew 2:13-18",summary:"Joseph takes Mary and Jesus to Egypt after the warning."},
  {category:"Christmas",title:"The Return to Nazareth",book:"Matthew",reference:"Matthew 2:19-23",summary:"The family returns and settles in Nazareth."},
  {category:"Christmas Prophecy",title:"The Sign of Immanuel",book:"Isaiah",reference:"Isaiah 7:14",summary:"An Old Testament prophecy often connected with the Christmas story; read in its original context."},
  {category:"Christmas Prophecy",title:"The Promised Child and Prince of Peace",book:"Isaiah",reference:"Isaiah 9:6-7",summary:"A prophetic passage about the promised child and his reign."},
  {category:"Christmas Prophecy",title:"The Ruler from Bethlehem",book:"Micah",reference:"Micah 5:2-5",summary:"The prophecy concerning a ruler coming from Bethlehem."},
  {category:"Old Testament",title:"Creation",book:"Genesis",reference:"Genesis 1:1-2:3",summary:"The biblical account of creation."},
  {category:"Old Testament",title:"Noah and the Ark",book:"Genesis",reference:"Genesis 6:9-9:17",summary:"Noah, the flood and God's covenant."},
  {category:"Old Testament",title:"Moses and the Burning Bush",book:"Exodus",reference:"Exodus 3:1-4:17",summary:"God calls Moses."},
  {category:"Old Testament",title:"David and Goliath",book:"1 Samuel",reference:"1 Samuel 17:1-58",summary:"David faces Goliath."},
  {category:"New Testament",title:"The Good Samaritan",book:"Luke",reference:"Luke 10:25-37",summary:"Jesus teaches through the parable of the Good Samaritan."},
  {category:"New Testament",title:"The Prodigal Son",book:"Luke",reference:"Luke 15:11-32",summary:"Jesus tells the parable of a father and his returning son."},
  {category:"New Testament",title:"The Resurrection of Jesus",book:"Matthew",reference:"Matthew 28:1-10",summary:"The women discover the empty tomb and meet the risen Jesus."}
];
const PROTESTANT_BIBLE_BOOKS = ["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth","1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther","Job","Psalms","Proverbs","Ecclesiastes","Song of Solomon","Isaiah","Jeremiah","Lamentations","Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah","Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians","2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians","1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John","2 John","3 John","Jude","Revelation"];
const labels = {
  en: { dashboard:"Dashboard", kids:"Kids Studio", ideas:"Story Ideas", research:"Research Radar", shorts:"Shorts Editor", bible:"Holy Bible Stories", stories:"Story Library", voice:"Voice Studio", videos:"Wan Video Studio", publisher:"Publisher", analytics:"Analytics", media:"Media Library", settings:"Settings", rights:"Rights Desk", writer:"Script Writer", wan:"Wan 2.2 Studio", welcome:"Turn original stories into videos.", sub:"Plan, write, produce and publish English and Urdu stories from one place.", create:"New story", search:"Search stories…", pipeline:"Production pipeline", quick:"Quick actions", recent:"Recent stories", empty:"No stories yet. Create your first story.", title:"Story title", language:"Language", cancel:"Cancel", save:"Save draft", draft:"Draft", preview:"Phase 1 preview · Local browser storage" },
  ur: { dashboard:"ڈیش بورڈ", kids:"بچوں کا اسٹوڈیو", ideas:"کہانی کے خیالات", research:"ریسرچ ریڈار", shorts:"شارٹس ایڈیٹر", bible:"بائبل کی کہانیاں", stories:"کہانیوں کی لائبریری", voice:"وائس اسٹوڈیو", videos:"وان ویڈیو اسٹوڈیو", publisher:"پبلشر", analytics:"تجزیات", media:"میڈیا لائبریری", settings:"ترتیبات", rights:"حقوق کی جانچ", writer:"اسکرپٹ رائٹر", wan:"وان 2.2 اسٹوڈیو", welcome:"اپنی کہانیوں کو ویڈیوز میں بدلیں۔", sub:"ایک جگہ سے اردو اور انگریزی کہانیاں لکھیں، تیار کریں اور شائع کریں۔", create:"نئی کہانی", search:"کہانیاں تلاش کریں…", pipeline:"پروڈکشن پائپ لائن", quick:"فوری اقدامات", recent:"حالیہ کہانیاں", empty:"ابھی کوئی کہانی نہیں۔ پہلی کہانی بنائیں۔", title:"کہانی کا عنوان", language:"زبان", cancel:"منسوخ", save:"ڈرافٹ محفوظ کریں", draft:"ڈرافٹ", preview:"فیز ۱ پیش نظارہ · مقامی براؤزر اسٹوریج" }
};
const nav = [
  ["dashboard", Activity], ["kids", Clapperboard], ["ideas", Lightbulb], ["research", Search], ["shorts", Scissors], ["bible", BookOpen], ["writer", FilePenLine], ["stories", BookOpen], ["voice", Headphones],
  ["wan", Film], ["videos", Film], ["media", Clapperboard], ["publisher", Youtube], ["analytics", Activity], ["rights", ShieldCheck], ["settings", Settings]
] as const;
function loadStories(): Story[] {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (!value) return [];
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is Story =>
      !!item && (typeof item.id === "number" || typeof item.id === "string") && typeof item.title === "string" &&
      typeof item.language === "string" && typeof item.script === "string"
    ) : [];
  } catch { return []; }
}
export default function App() {
  const [lang,setLang] = useState<"en"|"ur">("en");
  const [active,setActive] = useState("dashboard");
  const [stories,setStories] = useState<Story[]>(loadStories);
  const [query,setQuery] = useState("");
  const [modal,setModal] = useState(false);
  const [title,setTitle] = useState("");
  const [script,setScript] = useState("");
  const [storyLang,setStoryLang] = useState("English");
  const [editingId,setEditingId] = useState<string|number|null>(null);
  const [ideaCategory,setIdeaCategory] = useState("All");
  const [ideaSearch,setIdeaSearch] = useState("");
  const [bibleBook,setBibleBook] = useState("Genesis");
  const [bibleReference,setBibleReference] = useState("");
  const [bibleStoryTitle,setBibleStoryTitle] = useState("");
  const [biblePresetTitle,setBiblePresetTitle] = useState("");
  const [writerTitle,setWriterTitle] = useState("");
  const [writerPremise,setWriterPremise] = useState("");
  const [writerGenre,setWriterGenre] = useState("Drama");
  const [writerLanguage,setWriterLanguage] = useState("English");
  const [writerScenes,setWriterScenes] = useState("5");
  const [writerFormat,setWriterFormat] = useState("Long-form");
  const [musicMood,setMusicMood] = useState("Playful Kids");
  const [writerGenerating,setWriterGenerating] = useState(false);
  const [writerError,setWriterError] = useState("");
  const [writerOutput,setWriterOutput] = useState("");
  const [cloudStatus,setCloudStatus] = useState("Connecting to cloud library…");
  const [voiceText,setVoiceText] = useState("");
  const [voiceLanguage,setVoiceLanguage] = useState("English");
  const [voiceName,setVoiceName] = useState("");
  const [voiceRate,setVoiceRate] = useState(1);
  const [voicePitch,setVoicePitch] = useState(1);
  const [voiceStatus,setVoiceStatus] = useState("Ready for a browser voice preview");
  const [availableVoices,setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [videoStoryId,setVideoStoryId] = useState("");
  const [productionJobs,setProductionJobs] = useState<ProductionJob[]>([]);
  const [mediaAssets,setMediaAssets] = useState<MediaAsset[]>([]);
  const [mediaLoading,setMediaLoading] = useState(false);
  const [mediaError,setMediaError] = useState("");
  const [mediaPreview,setMediaPreview] = useState<{url:string;type:string;name:string}|null>(null);
  const [jobsLoading,setJobsLoading] = useState(false);
  const [jobError,setJobError] = useState("");
  const [queueingType,setQueueingType] = useState("");
  const [videoRendering,setVideoRendering] = useState(false);
  const [videoProgress,setVideoProgress] = useState(0);
  const [videoError,setVideoError] = useState("");
  const [renderedVideoUrl,setRenderedVideoUrl] = useState("");
  const [thumbnailUrl,setThumbnailUrl] = useState("");
  const [connectedAccounts,setConnectedAccounts] = useState<Awaited<ReturnType<typeof getConnectedAccounts>>>([]);
  const [connectionsLoading,setConnectionsLoading] = useState(false);
  const [connectionsError,setConnectionsError] = useState("");
  const [connectingPlatform,setConnectingPlatform] = useState("");
  const [connectionMessage,setConnectionMessage] = useState("");
  const [publishReviews,setPublishReviews] = useState<PublishReview[]>([]);
  const [publishAssetId,setPublishAssetId] = useState("");
  const [rightsAssets,setRightsAssets] = useState<RightsAsset[]>([]);
  const [publishSourceAssetId,setPublishSourceAssetId] = useState("");
  const [publishIntegrationId,setPublishIntegrationId] = useState("");
  const [publishTitle,setPublishTitle] = useState("");
  const [publishDescription,setPublishDescription] = useState("");
  const [publishTags,setPublishTags] = useState("");
  const [publishPrivacy,setPublishPrivacy] = useState<"private"|"unlisted"|"public">("private");
  const [publishMadeForKids,setPublishMadeForKids] = useState(false);
  const [publishSchedule,setPublishSchedule] = useState("");
  const [publishLoading,setPublishLoading] = useState(false);
  const [publishMetadataLoading,setPublishMetadataLoading] = useState(false);
  const [publishBusyId,setPublishBusyId] = useState("");
  const [publishError,setPublishError] = useState("");
  const [publishMessage,setPublishMessage] = useState("");
  const [analyticsIntegrationId,setAnalyticsIntegrationId] = useState("");
  const [analyticsStartDate,setAnalyticsStartDate] = useState(()=>new Date(Date.now()-29*86400000).toISOString().slice(0,10));
  const [analyticsEndDate,setAnalyticsEndDate] = useState(()=>new Date().toISOString().slice(0,10));
  const [analyticsReport,setAnalyticsReport] = useState<YouTubeAnalyticsReport|null>(null);
  const [videoAnalyticsReport,setVideoAnalyticsReport] = useState<YouTubeAnalyticsReport|null>(null);
  const [analyticsLoading,setAnalyticsLoading] = useState(false);
  const [analyticsError,setAnalyticsError] = useState("");
  const [kaggleStatus,setKaggleStatus] = useState<{configured:boolean;connected:boolean;status:string;checkedAt?:string}|null>(null);
  const [kaggleLoading,setKaggleLoading] = useState(false);
  const [kaggleError,setKaggleError] = useState("");
  const t = labels[lang];
  useEffect(() => {
    if (active !== "publisher") return;
    let mounted = true;
    setPublishLoading(true);
    setPublishError("");
    Promise.all([getMediaAssets(),getConnectedAccounts(),getPublishReviews(),getRightsAssets()])
      .then(([assets,accounts,reviews,rights]) => {
        if (!mounted) return;
        setMediaAssets(assets);
        setConnectedAccounts(accounts);
        setPublishReviews(reviews);
        setRightsAssets(rights);
        if (!publishSourceAssetId) { const cleared = rights.find(asset => asset.clearance.cleared && asset.allowed_platforms.includes("youtube")); if (cleared) setPublishSourceAssetId(cleared.id); }
        if (!publishAssetId && assets.length) {
          const firstVideo = assets.find(asset => asset.mime_type.startsWith("video/"));
          if (firstVideo) {
            setPublishAssetId(firstVideo.id);
            const story = stories.find(item => String(item.id) === String(firstVideo.story_id));
            if (story) setPublishTitle(story.title);
          }
        }
        if (!publishIntegrationId) {
          const firstYouTube = accounts.find(account => account.provider === "youtube" && account.status === "connected");
          if (firstYouTube) setPublishIntegrationId(firstYouTube.id);
        }
      })
      .catch(error => { if (mounted) setPublishError(error instanceof Error ? error.message : "Unable to load publishing workspace."); })
      .finally(() => { if (mounted) setPublishLoading(false); });
    return () => { mounted = false; };
  }, [active]);
  useEffect(() => {
    if (active !== "analytics") return;
    let mounted = true;
    setAnalyticsLoading(true);
    setAnalyticsError("");
    getConnectedAccounts().then(async accounts => {
      if (!mounted) return;
      setConnectedAccounts(accounts);
      const chosen = accounts.find(account=>account.provider==="youtube"&&account.status==="connected");
      if (!chosen) { setAnalyticsError("Connect a YouTube channel in Settings to view channel analytics."); setAnalyticsReport(null); return; }
      setAnalyticsIntegrationId(current=>current||chosen.id);
      try {
        const [report,videoReport] = await Promise.all([
          getYouTubeAnalytics(chosen.id,analyticsStartDate,analyticsEndDate,"daily"),
          getYouTubeAnalytics(chosen.id,analyticsStartDate,analyticsEndDate,"videos")
        ]);
        if (mounted) { setAnalyticsReport(report); setVideoAnalyticsReport(videoReport); }
      } catch (error) {
        if (mounted) setAnalyticsError(error instanceof Error?error.message:"Unable to load YouTube analytics.");
      }
    }).catch(error=>{if(mounted)setAnalyticsError(error instanceof Error?error.message:"Unable to load connected YouTube channels.");})
      .finally(()=>{if(mounted)setAnalyticsLoading(false);});
    return ()=>{mounted=false;};
  },[active]);
  useEffect(() => {
    if (active !== "settings") return;
    let mounted = true;
    setConnectionsLoading(true);
    setConnectionsError("");
    getConnectedAccounts()
      .then(accounts => { if (mounted) setConnectedAccounts(accounts); })
      .catch(error => { if (mounted) setConnectionsError(error instanceof Error ? error.message : "Unable to load connected accounts."); })
      .finally(() => { if (mounted) setConnectionsLoading(false); });
    setKaggleLoading(true);
    setKaggleError("");
    getKaggleConnectionStatus()
      .then(status => { if (mounted) setKaggleStatus(status); })
      .catch(error => { if (mounted) setKaggleError(error instanceof Error ? error.message : "Unable to check Kaggle connection."); })
      .finally(() => { if (mounted) setKaggleLoading(false); });
    return () => { mounted = false; };
  }, [active]);
  useEffect(() => {
    if (!("speechSynthesis" in window)) { setVoiceStatus("Speech synthesis is not supported in this browser"); return; }
    const loadVoices = () => setAvailableVoices(window.speechSynthesis.getVoices());
    loadVoices(); window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => { window.speechSynthesis.removeEventListener("voiceschanged", loadVoices); window.speechSynthesis.cancel(); };
  }, []);
  const speakPreview = () => {
    if (!voiceText.trim() || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(voiceText);
    utterance.lang = voiceLanguage === "Urdu" ? "ur-PK" : "en-US";
    const selected = availableVoices.find(v => v.name === voiceName); if (selected) utterance.voice = selected;
    utterance.rate = voiceRate; utterance.pitch = voicePitch;
    utterance.onend = () => setVoiceStatus("Preview finished"); utterance.onerror = () => setVoiceStatus("This browser voice could not read the selected text");
    window.speechSynthesis.speak(utterance); setVoiceStatus("Playing browser voice preview…");
  };
  const stopPreview = () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); setVoiceStatus("Preview stopped"); };
  const selectedVideoStory = stories.find(s => String(s.id) === videoStoryId) || stories[0];
  const videoScenes = selectedVideoStory?.script.split(/(?=SCENE\s+\d+)/i).map(s => s.trim()).filter(Boolean) || [];
  const exportCaptions = () => {
    if (!selectedVideoStory?.script.trim()) return;
    const lines = selectedVideoStory.script.split(/(?<=[.!?؟])\s+/).map(s => s.trim()).filter(Boolean).slice(0,80);
    const stamp = (seconds:number) => { const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),sec=seconds%60; return String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":"+String(sec).padStart(2,"0")+",000"; };
    const srt = lines.map((line,i) => (i+1)+"\n"+stamp(i*5)+" --> "+stamp((i+1)*5)+"\n"+line).join("\n\n");
    const url = URL.createObjectURL(new Blob([srt],{type:"text/plain;charset=utf-8"}));
    const a=document.createElement("a"); a.href=url; a.download=String(selectedVideoStory?.title ?? "noshaab-video").replace(/[^a-z0-9-_]+/gi,"-")+".srt"; a.click(); URL.revokeObjectURL(url);
  };
  const renderBrowserVideo = async () => {
    if (!selectedVideoStory?.script.trim()) return;
    if (!("MediaRecorder" in window) || !HTMLCanvasElement.prototype.captureStream) {
      setVideoError("This browser does not support canvas video recording. Please use the latest Chrome or Edge.");
      return;
    }
    setVideoRendering(true); setVideoProgress(0); setVideoError("");
    let stream: MediaStream | null = null;
    let audioContext: AudioContext | null = null;
    let musicOscillators: OscillatorNode[] = [];
    let recorder: MediaRecorder | null = null;
    try {
      const scenes = (videoScenes.length ? videoScenes : selectedVideoStory.script.split(/(?<=[.!?؟])\s+/).map(s=>s.trim()).filter(Boolean)).slice(0,12);
      if (!scenes.length) throw new Error("Add script text before rendering a video.");
      const canvas = document.createElement("canvas"); canvas.width=1280; canvas.height=720;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not start the video canvas.");
      const draw = (scene:string,index:number,progress:number) => {
        const gradient=ctx.createLinearGradient(0,0,1280,720);
        gradient.addColorStop(0,"#111820"); gradient.addColorStop(.55,"#29251f"); gradient.addColorStop(1,"#10151c");
        ctx.fillStyle=gradient;ctx.fillRect(0,0,1280,720);
        ctx.fillStyle="rgba(197,160,89,.10)";ctx.beginPath();ctx.arc(1080,180,250,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle="rgba(197,160,89,.35)";ctx.lineWidth=2;ctx.strokeRect(54,54,1172,612);
        ctx.fillStyle="#c5a059";ctx.font="600 19px Arial";ctx.fillText("NOSHAABSTUDIO  /  ORIGINAL STORY",82,112);
        ctx.fillStyle="#f4eee3";ctx.font="700 46px Arial";
        const title=String(selectedVideoStory?.title ?? "Untitled story").slice(0,64);ctx.fillText(title,82,205);
        ctx.fillStyle="#d8d5cf";ctx.font="28px Arial";
        const words=String(scene ?? "").replace(/\s+/g," ").trim().split(" ").filter(Boolean);let line="",y=290;
        for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>1050){ctx.fillText(line,82,y);line=word;y+=43;if(y>520)break;}else line=test;}
        if(line&&y<=540)ctx.fillText(line,82,y);
        ctx.fillStyle="rgba(255,255,255,.18)";ctx.fillRect(82,600,1116,5);
        ctx.fillStyle="#c5a059";ctx.fillRect(82,600,1116*progress,5);
        ctx.fillStyle="#b9b5ac";ctx.font="18px Arial";ctx.fillText("SCENE "+String(index+1).padStart(2,"0")+"  /  "+String(scenes.length).padStart(2,"0"),82,642);
        ctx.fillText("STORY VISUAL EDITION",950,642);
      };
      draw(scenes[0],0,0);
      canvas.toBlob(blob=>{if(blob){if(thumbnailUrl)URL.revokeObjectURL(thumbnailUrl);setThumbnailUrl(URL.createObjectURL(blob));}},"image/png");
      stream=canvas.captureStream(30);
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) throw new Error("This browser does not support Web Audio background music.");
      audioContext = new AudioContextClass();
      await audioContext.resume();
      const musicDestination = audioContext.createMediaStreamDestination();
      const musicGain = audioContext.createGain();
      musicGain.gain.value = 0.035;
      musicGain.connect(musicDestination);
      const chordSets:Record<string,number[]> = {
        "Playful Kids":[261.63,329.63,392.00],
        "Gentle Lullaby":[220.00,261.63,329.63],
        "Adventure":[196.00,246.94,293.66],
        "Calm Piano":[174.61,220.00,261.63]
      };
      musicOscillators = (chordSets[musicMood] || chordSets["Playful Kids"]).map((frequency:number,index:number)=>{
        const oscillator=audioContext!.createOscillator();
        const voiceGain=audioContext!.createGain();
        oscillator.type=index===0?"sine":"triangle";
        oscillator.frequency.value=frequency;
        voiceGain.gain.value=index===0?0.55:0.22;
        oscillator.connect(voiceGain);voiceGain.connect(musicGain);oscillator.start();
        return oscillator;
      });
      for(const track of musicDestination.stream.getAudioTracks()) stream.addTrack(track);
      const mimeType=MediaRecorder.isTypeSupported("video/webm;codecs=vp9")?"video/webm;codecs=vp9":"video/webm";
      if (!MediaRecorder.isTypeSupported(mimeType)) throw new Error("This browser does not support a compatible WebM video encoder.");
      recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5000000});
      const chunks:BlobPart[]=[];
      const completed=new Promise<void>((resolve,reject)=>{
        recorder!.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        recorder!.onerror=()=>reject(new Error("Browser video recording failed."));
        recorder!.onstop=()=>{const blob=new Blob(chunks,{type:"video/webm"});if(!blob.size){reject(new Error("The browser returned an empty video."));return;}if(renderedVideoUrl)URL.revokeObjectURL(renderedVideoUrl);setRenderedVideoUrl(URL.createObjectURL(blob));resolve();};
      });
      recorder.start(250);
      const sceneMs=3500;const total=sceneMs*scenes.length;const started=performance.now();
      await new Promise<void>(resolve=>{
        const frame=(now:number)=>{
          const elapsed=Math.min(now-started,total);const index=Math.min(scenes.length-1,Math.floor(elapsed/sceneMs));const within=(elapsed-index*sceneMs)/sceneMs;
          draw(scenes[index],index,Math.min(1,within));setVideoProgress(Math.round(elapsed/total*100));
          if(elapsed>=total)resolve();else requestAnimationFrame(frame);
        };requestAnimationFrame(frame);
      });
      recorder.stop();
      await completed;
      setVideoProgress(100);
    } catch(error) {
      setVideoError(error instanceof Error?error.message:"Video export failed.");
    } finally {
      if (recorder && recorder.state !== "inactive") {
        try { recorder.stop(); } catch { /* Recorder may already have stopped. */ }
      }
      stream?.getTracks().forEach(track=>track.stop());
      musicOscillators.forEach(oscillator=>{try{oscillator.stop();}catch{}});
      if (audioContext && audioContext.state !== "closed") {
        try { await audioContext.close(); } catch { /* Release failure must not hide the render result. */ }
      }
      setVideoRendering(false);
    }
  };
  const downloadThumbnail = () => {
    if(!thumbnailUrl)return;const a=document.createElement("a");a.href=thumbnailUrl;a.download=(selectedVideoStory?.title||"noshaabstudio")+"-thumbnail.png";a.click();
  };
  const downloadRenderedVideo = () => {
    if(!renderedVideoUrl)return;const a=document.createElement("a");a.href=renderedVideoUrl;a.download=(selectedVideoStory?.title||"noshaabstudio")+"-video.webm";a.click();
  };
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stories)); }
    catch { /* Browser storage may be disabled or full; the current session remains usable. */ }
  }, [stories]);
  useEffect(() => {
    let active = true;
    const sync = async () => {
      try {
        let remote = await getStories();
        if (remote) {
          // Upload only the local-only drafts captured at sync start. Track successful
          // uploads so a draft created while the request is in flight is never lost.
          const pendingAtStart = stories.filter(draft => typeof draft.id === "number");
          const uploadedIds = new Set<number>();
          for (const draft of pendingAtStart) {
            const saved = await createStory({ title: draft.title, language: draft.language, script: draft.script });
            if (saved) uploadedIds.add(Number(draft.id));
          }
          if (uploadedIds.size) remote = await getStories();
          if (active && remote) {
            setStories(current => {
              const stillPending = current.filter(draft =>
                typeof draft.id === "number" && !uploadedIds.has(Number(draft.id))
              );
              const remoteIds = new Set(remote!.map(story => String(story.id)));
              const pendingIds = new Set(stillPending.map(story => String(story.id)));
              return [...stillPending, ...remote!.filter(story =>
                !pendingIds.has(String(story.id)) && remoteIds.has(String(story.id))
              )];
            });
            setCloudStatus(uploadedIds.size ? "Cloud library synced · local drafts preserved" : "Cloud library synced");
          }
        }
      } catch {
        if (active) setCloudStatus("Offline cache · cloud sync unavailable");
      }
    };
    void sync();
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (active !== "videos") return;
    let mounted = true;
    const refresh = async (showLoading = false) => {
      if (showLoading) setJobsLoading(true);
      try {
        const jobs = await getProductionJobs();
        if (mounted) { setProductionJobs(jobs); setJobError(""); }
      } catch (error) {
        if (mounted) setJobError(error instanceof Error ? error.message : "Unable to load production queue.");
      } finally {
        if (mounted && showLoading) setJobsLoading(false);
      }
    };
    void refresh(true);
    // Keep the queue in sync with the cloud worker so the UI never stays stuck at a stale 0%.
    const timer = window.setInterval(() => { void refresh(false); }, 8000);
    return () => { mounted = false; window.clearInterval(timer); };
  },[active]);
  useEffect(() => {
    if(active!=="media") return;
    let mounted=true;
    setMediaLoading(true);setMediaError("");
    getMediaAssets().then(items=>{if(mounted)setMediaAssets(items);})
      .catch(error=>{if(mounted)setMediaError(error instanceof Error?error.message:"Unable to load media library.");})
      .finally(()=>{if(mounted)setMediaLoading(false);});
    return ()=>{mounted=false;};
  },[active]);
  const openMediaAsset = async (asset:MediaAsset) => {
    setMediaError("");
    try {
      const blob=await downloadMediaAsset(asset.id);
      const url=URL.createObjectURL(blob);
      setMediaPreview(current=>{if(current)URL.revokeObjectURL(current.url);return {url,type:asset.mime_type,name:asset.file_name};});
    } catch(error) {setMediaError(error instanceof Error?error.message:"Unable to open media asset.");}
  };
  const refreshProductionJobs = async () => {
    setJobsLoading(true);setJobError("");
    try { setProductionJobs(await getProductionJobs()); }
    catch(error){setJobError(error instanceof Error?error.message:"Unable to refresh production queue.");}
    finally{setJobsLoading(false);}
  };
  const queueProductionJob = async (type:ProductionJob["job_type"]) => {
    if(!selectedVideoStory || typeof selectedVideoStory.id!=="string") {setJobError("Save this story to the cloud library before adding it to the production queue.");return;}
    setQueueingType(type);setJobError("");
    try { await createProductionJob(selectedVideoStory.id,type); await refreshProductionJobs(); }
    catch(error){setJobError(error instanceof Error?error.message:"Unable to queue production job.");}
    finally{setQueueingType("");}
  };
  const cancelQueuedJob = async (id:string) => {
    setJobError("");
    try {await cancelProductionJob(id);await refreshProductionJobs();}
    catch(error){setJobError(error instanceof Error?error.message:"Unable to cancel this job.");}
  };
  const generatePublishMetadata = async () => {
    const asset = mediaAssets.find(item=>item.id===publishAssetId);
    const story = stories.find(item=>String(item.id)===String(asset?.story_id));
    if (!story?.script.trim()) { setPublishError("The selected video's saved story script is not available for AI metadata generation."); return; }
    setPublishMetadataLoading(true); setPublishError(""); setPublishMessage("");
    try {
      const metadata = await generateYouTubeMetadata({title:publishTitle||story.title,script:story.script,language:story.language,format:writerFormat});
      setPublishTitle(metadata.title);
      setPublishDescription([metadata.description,metadata.hashtags.length?metadata.hashtags.join(" "):""].filter(Boolean).join("\n\n"));
      setPublishTags(metadata.tags.join(", "));
      setPublishMessage("AI metadata generated. Please review the title, description and tags before submitting.");
    } catch(error) {
      setPublishError(error instanceof Error?error.message:"AI metadata generation failed.");
    } finally { setPublishMetadataLoading(false); }
  };
  const submitPublishReview = async () => {
    const asset = mediaAssets.find(item => item.id === publishAssetId);
    if (!asset || !asset.story_id) { setPublishError("Choose a generated video linked to a saved story."); return; }
    if (!publishSourceAssetId) { setPublishError("Register and select a rights-cleared source asset in the Rights Desk first."); return; }
    if (!publishIntegrationId) { setPublishError("Connect and select a YouTube channel first."); return; }
    if (!publishTitle.trim()) { setPublishError("Enter a YouTube title."); return; }
    setPublishBusyId("create"); setPublishError(""); setPublishMessage("");
    try {
      const scheduledAt = publishSchedule ? new Date(publishSchedule).toISOString() : null;
      await createPublishReview({
        story_id: asset.story_id,
        media_asset_id: asset.id,
        source_asset_id: publishSourceAssetId,
        integration_id: publishIntegrationId,
        title: publishTitle.trim(),
        description: publishDescription,
        tags: publishTags.split(",").map(tag=>tag.trim()).filter(Boolean),
        privacy_status: publishPrivacy,
        made_for_kids: publishMadeForKids,
        scheduled_at: scheduledAt
      });
      setPublishMessage("Video submitted for review. It will not upload until you approve it.");
      setPublishReviews(await getPublishReviews());
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "Unable to submit the video for review.");
    } finally { setPublishBusyId(""); }
  };
  const approvePublishingReview = async (id:string) => {
    setPublishBusyId(id); setPublishError(""); setPublishMessage("");
    try {
      const result = await approvePublishReview(id);
      setPublishMessage(result.published_url ? (result.status==="scheduled"?"YouTube video uploaded and scheduled: ":"YouTube video uploaded: ")+result.published_url : "Publishing approval processed.");
      setPublishReviews(await getPublishReviews());
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "YouTube upload failed.");
      try { setPublishReviews(await getPublishReviews()); } catch { /* Keep the current review list visible. */ }
    } finally { setPublishBusyId(""); }
  };
  const rejectPublishingReview = async (id:string) => {
    setPublishBusyId(id); setPublishError(""); setPublishMessage("");
    try {
      await rejectPublishReview(id);
      setPublishMessage("Publishing request rejected. No upload was made.");
      setPublishReviews(await getPublishReviews());
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "Unable to reject this request.");
    } finally { setPublishBusyId(""); }
  };
  const loadAnalyticsReport = async () => {
    if (!analyticsIntegrationId) { setAnalyticsError("Select a connected YouTube channel."); return; }
    setAnalyticsLoading(true); setAnalyticsError("");
    try {
      const [report,videoReport] = await Promise.all([
        getYouTubeAnalytics(analyticsIntegrationId,analyticsStartDate,analyticsEndDate,"daily"),
        getYouTubeAnalytics(analyticsIntegrationId,analyticsStartDate,analyticsEndDate,"videos")
      ]);
      setAnalyticsReport(report); setVideoAnalyticsReport(videoReport);
    }
    catch(error) { setAnalyticsError(error instanceof Error?error.message:"Unable to load YouTube analytics."); }
    finally { setAnalyticsLoading(false); }
  };
  const connectSocialAccount = async (provider:"youtube"|"facebook"|"instagram"|"bilibili"|"tiktok") => {
    setConnectingPlatform(provider);
    setConnectionMessage("");
    try {
      const result = await startSocialConnection(provider);
      window.location.assign(result.authorization_url);
    } catch (error) {
      setConnectionMessage(error instanceof Error ? error.message : "Unable to start account connection.");
      setConnectingPlatform("");
    }
  };
  const filtered = useMemo(()=>stories.filter(s=>(s.title+" "+s.script).toLowerCase().includes(query.toLowerCase())),[stories,query]);
  const openNew = () => { setEditingId(null); setTitle(""); setScript(""); setStoryLang("English"); setModal(true); };
  const openEdit = (story: Story) => { setEditingId(story.id); setTitle(story.title); setScript(story.script); setStoryLang(story.language); setModal(true); };
  const saveStory = async () => {
    if (!title.trim()) return;
    const now = Date.now();
    try {
      const saved = editingId !== null
        ? await updateStory(String(editingId), { title: title.trim(), script, language: storyLang })
        : await createStory({ title: title.trim(), script, language: storyLang });
      if (saved) {
        setStories(current => editingId !== null
          ? current.map(s => s.id === editingId ? saved : s)
          : [saved, ...current.filter(s => s.id !== saved.id)]);
        setCloudStatus("Cloud library synced");
      } else if (editingId !== null) {
        setStories(current => current.map(s => s.id === editingId ? {...s,title:title.trim(),script,language:storyLang,updatedAt:now} : s));
      } else {
        setStories(current => [{id:now,title:title.trim(),script,language:storyLang,status:"Draft",date:new Date().toLocaleDateString(),updatedAt:now},...current]);
      }
    } catch {
      setCloudStatus("Local save completed · cloud sync needs attention");
      setStories(current => editingId !== null
        ? current.map(s => s.id === editingId ? {...s,title:title.trim(),script,language:storyLang,updatedAt:now} : s)
        : [{id:now,title:title.trim(),script,language:storyLang,status:"Draft",date:new Date().toLocaleDateString(),updatedAt:now},...current]);
    }
    setTitle(""); setScript(""); setEditingId(null); setModal(false); setActive("stories");
  };
  const deleteStory = async (id:string|number) => {
    try {
      if (typeof id === "string") await deleteCloudStory(id);
      setStories(current=>current.filter(s=>s.id!==id));
      setCloudStatus("Cloud library synced");
    } catch { setCloudStatus("Delete could not sync · story retained"); }
  };
  const filteredIdeas = IDEA_BANK.filter(idea=>(ideaCategory==="All"||idea.category===ideaCategory) && (idea.title+" "+idea.hook+" "+idea.category).toLowerCase().includes(ideaSearch.toLowerCase()));
  const useIdea = (idea:typeof IDEA_BANK[number]) => { setEditingId(null); setTitle(idea.title); setScript("STORY PREMISE\n"+idea.hook+"\n\nSUGGESTED STORY BEATS\n"+idea.beats.split("|").map((beat,i)=>(i+1)+". "+beat).join("\n")); setStoryLang("English"); setModal(true); };
  const generateAiScript = async () => {
    if (!writerTitle.trim() || !writerPremise.trim()) return;
    setWriterGenerating(true); setWriterError("");
    try {
      const result = await generateScript({ title: writerTitle, premise: writerPremise, genre: writerGenre, language: writerLanguage, scenes: Number(writerScenes), format: writerFormat });
      setWriterOutput(result.script);
    } catch (error) { setWriterError(error instanceof Error ? error.message : "AI script generation failed."); }
    finally { setWriterGenerating(false); }
  };
  const buildOutline = () => { if(!writerTitle.trim()||!writerPremise.trim()) return; const count=Number(writerScenes); const acts=["Opening image and character introduction","Inciting incident: the story changes","Rising action: a complication deepens","Turning point: a difficult choice","Climax and emotional resolution","Closing image and takeaway"]; const scenes=Array.from({length:count},(_,i)=>"SCENE "+(i+1)+" — "+(acts[i]||"A new complication or revelation")+"\nSetting: [Choose a location]\nAction: [Describe what happens in this scene]\nDialogue: [Add character dialogue]\nVisual direction: [Describe the key shot]"); setWriterOutput("TITLE: "+writerTitle.trim()+"\nGENRE: "+writerGenre+" | LANGUAGE: "+writerLanguage+"\n\nPREMISE\n"+writerPremise.trim()+"\n\nSCENE-BY-SCENE SCRIPT OUTLINE\n\n"+scenes.join("\n\n")); };
  const saveWriterDraft = async () => { if(!writerTitle.trim()||!writerOutput.trim()) return; const now=Date.now(); try { const saved=await createStory({title:writerTitle.trim(),language:writerLanguage,script:writerOutput}); if(saved){setStories(current=>[saved,...current.filter(s=>s.id!==saved.id)]);setCloudStatus("Cloud library synced");} else {setStories(current=>[{id:now,title:writerTitle.trim(),language:writerLanguage,status:"Draft",date:new Date().toLocaleDateString(),script:writerOutput,updatedAt:now},...current]);} } catch {setCloudStatus("Local save completed · cloud sync needs attention");setStories(current=>[{id:now,title:writerTitle.trim(),language:writerLanguage,status:"Draft",date:new Date().toLocaleDateString(),script:writerOutput,updatedAt:now},...current]);} setActive("stories"); setWriterOutput(""); };
  const current = nav.find(([key])=>key===active);
  const titleText = current ? t[current[0] as keyof typeof t] : t.dashboard;
  return <div className={lang==="ur"?"app rtl":"app"}>
    <aside className="sidebar">
      <div className="brand"><img className="brand-logo" src="/noshaabstudio-logo.svg" alt="Noshaab Studio Production House"/><div><b>NOSHAAB STUDIO</b><small>PRODUCTION HOUSE</small></div></div>
      <div className="workspace">CREATOR WORKSPACE</div>
      <nav>{nav.map(([key,Icon])=><button key={key} data-testid={"nav-"+key} className={active===key?"nav-item active":"nav-item"} onClick={()=>setActive(key)}><Icon size={18}/><span>{t[key]}</span></button>)}</nav>
      <div className="side-bottom"><span className="online-dot"/> Private creator workspace <small>{cloudStatus}</small></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="muted">WORKSPACE</span><b> / {titleText}</b></div><div className="top-actions"><button className="lang-btn" onClick={()=>setLang(lang==="en"?"ur":"en")}><Languages size={16}/>{lang==="en"?"اردو":"English"}</button><div className="avatar">NS</div></div></header>
      <div className="content">
        {active==="rights" ? <RightsDesk/> : active==="research" ? <ResearchRadar/> : active==="shorts" ? <ShortsEditor/> : active==="kids" ? <KidsStudio/> : active==="wan" ? <WanStudio/> : active==="voice" ? <WanStudio initialPanel="voice"/> : active==="videos" ? <WanStudio initialPanel="create"/> : active==="dashboard" ? <>
          <section className="hero"><div className="hero-copy"><div className="eyebrow"><span className="spark"/> CREATOR WORKSPACE</div><h1>One topic. A complete production workflow.</h1><p>Choose a story, nursery rhyme or documentary topic. NOSHAAB STUDIO coordinates script, storyboard, visuals, voice, editing, thumbnails and publishing.</p><div className="hero-buttons"><button className="primary" onClick={openNew}><Plus size={17}/>{t.create}</button><button className="secondary" onClick={()=>setActive("publisher")}><Youtube size={17}/>Connect YouTube</button></div></div><div className="hero-art"><div className="glow"/><div className="art-tile"><Clapperboard size={38}/><small>ORIGINAL</small><b>STORY → VIDEO</b></div></div></section>
          <div className="preview"><span>{cloudStatus.toUpperCase()}</span> Cloud sync is attempted when the service is available. A local browser cache is kept as a fallback.</div>
          <section className="stats"><Stat icon={BookOpen} label="Stories" value={String(stories.length)} note={cloudStatus==="Cloud library synced"?"Private cloud library":"Local cache / sync pending"}/> <Stat icon={Activity} label="Drafts" value={String(stories.filter(s=>s.status==="Draft").length)} note="Ready for production"/><Stat icon={Film} label="Ready to produce" value="0" note="Rendering engine not connected"/><Stat icon={Youtube} label="Published" value="0" note="YouTube not connected"/></section>
          <div className="section-heading"><div><h2>{t.pipeline}</h2><p>Your story-to-video workflow</p></div><span className="muted">8 STAGES</span></div>
          <section className="pipeline">{[["01","Topic & research","You choose the subject",Lightbulb],["02","Script & lyrics","AI writes the creative package",BookOpen],["03","Scene planning","Storyboard and character bible",Clapperboard],["04","Images & video","Generate scene visuals and motion",Film],["05","Voice & music","Narration, singing and sound",Headphones],["06","Editing","Captions, effects and MP4 export",Film],["07","Thumbnail & SEO","Artwork, title and metadata",Clapperboard],["08","Publish","Approve and schedule",Youtube]].map(([n,name,desc,Icon]:any)=><div className="stage" key={n}><div className="stage-top"><span className="stage-icon"><Icon size={18}/></span><small>{n}</small></div><b>{name}</b><p>{desc}</p><span className="planned">Planned</span></div>)}</section>
          <section className="bottom-grid"><div className="panel"><div className="panel-head"><div><h2>{t.quick}</h2><p>Start your production workflow</p></div></div><div className="quick-grid"><Quick icon={Clapperboard} title="Kids & nursery rhymes" onClick={()=>setActive("kids")}/><Quick icon={Lightbulb} title="Find a story idea" onClick={()=>setActive("ideas")}/><Quick icon={BookOpen} title="Write a script" onClick={()=>setActive("writer")}/><Quick icon={Headphones} title="Create narration" onClick={()=>setActive("voice")}/><Quick icon={Film} title="Prepare a video" onClick={()=>setActive("videos")}/></div></div><div className="panel"><div className="panel-head"><div><h2>Getting started</h2><p>Next setup tasks</p></div></div><p className="task">01 <b>Create and save a story draft</b></p><p className="task">02 <b>Private Neon workspace configured</b></p><p className="task">03 <b>Connect your YouTube channel</b></p></div></section>
        </> : active==="bible" ? <>
          <div className="page-head"><div><div className="eyebrow">PROTESTANT CANON · 66 BOOKS</div><h1>Holy Bible Stories</h1><p className="page-subtitle">Choose a Bible event or topic. Noshaabstudio will show its book, chapter and verse reference before script generation.</p></div></div>
          <div className="preview"><span>WHERE DO REFERENCES COME FROM?</span> References are curated from the Protestant Bible (66-book canon). Always compare the passage with your chosen trusted Protestant translation before publishing. Chapter and verse references identify the passage; they are not generated guesses.</div>
          <div className="writer-layout"><section className="panel writer-brief">
            <h2>Choose a Bible story or topic</h2>
            <label>Story / topic catalogue</label>
            <select className="field" value={biblePresetTitle} onChange={e=>{const preset=BIBLE_STORY_PRESETS.find(item=>item.title===e.target.value);setBiblePresetTitle(e.target.value);if(preset){setBibleBook(preset.book);setBibleReference(preset.reference);setBibleStoryTitle(preset.title);}}}>
              <option value="">Choose a suggested Bible story…</option>
              {BIBLE_STORY_PRESETS.map(item=><option key={item.title} value={item.title}>{item.category} · {item.title}</option>)}
            </select>
            <label>Bible book</label><select className="field" value={bibleBook} onChange={e=>{setBibleBook(e.target.value);setBiblePresetTitle("");setBibleReference("");}}>{PROTESTANT_BIBLE_BOOKS.map(book=><option key={book}>{book}</option>)}</select>
            <label>Chapter and verse reference</label>
            <input className="field" value={bibleReference} onChange={e=>{setBibleReference(e.target.value);setBiblePresetTitle("");}} placeholder="e.g. Luke 2:1-20" maxLength={120}/>
            <small className="modal-note">Reference format: Book Chapter:Verse–Chapter:Verse. Example: Luke 2:1-20. For a single verse: Micah 5:2.</small>
            <label>Suggested story title</label><input className="field" value={bibleStoryTitle} onChange={e=>setBibleStoryTitle(e.target.value)} placeholder="Choose a story above or enter your own title" maxLength={160}/>
            <div className="preview"><span>SELECTED SCRIPTURE SOURCE</span><b>{bibleStoryTitle || "No story selected"}</b><br/>{bibleReference ? bibleReference : "Choose a topic or enter a reference"}<br/>Protestant Bible · {bibleBook}</div>
            <label>Output language</label><select className="field" value={writerLanguage} onChange={e=>setWriterLanguage(e.target.value)}><option>English</option><option>Urdu</option><option>English + Urdu</option></select>
            <button className="primary" disabled={!bibleReference.trim()||!bibleStoryTitle.trim()} onClick={()=>{setWriterTitle(bibleStoryTitle.trim());setWriterGenre("Bible Story");setWriterFormat("Long-form");setWriterScenes("6");setWriterPremise("SOURCE: Protestant Bible, "+bibleBook+" "+bibleReference.trim()+".\nSTORY TITLE: "+bibleStoryTitle.trim()+".\n\nCreate a faithful, reverent narrative adaptation based only on this cited passage. Preserve the biblical sequence and meaning. Do not invent events, characters, motives, dialogue, dates, locations, miracles, or quotations. Any necessary scene-setting must be clearly labelled as imaginative visual staging, not Scripture. Do not present paraphrase as a direct Bible quotation. Include the exact reference beside every scene and a final verse-by-verse Scripture reference checklist. If a detail is uncertain or not stated in the passage, explicitly mark it [NOT STATED IN SCRIPTURE] rather than guessing. End with a note that a human Bible reviewer must verify the script against the cited passage.");setWriterError("");setWriterOutput("");setActive("writer");}}><Plus size={16}/>Build Scripture-grounded script</button>
          </section><section className="panel writer-result">
            <h2>Christmas story collection</h2><p className="page-subtitle">Ready-to-select Christmas events and related prophecies, with references shown beside each title.</p>
            <div className="idea-filters">{["Christmas","Christmas Prophecy"].map(category=><span className="filter-chip selected" key={category}>{category}</span>)}</div>
            <div className="story-list">{BIBLE_STORY_PRESETS.filter(item=>item.category.startsWith("Christmas")).map(item=><button type="button" className="story-row" key={item.title} onClick={()=>{setBiblePresetTitle(item.title);setBibleBook(item.book);setBibleReference(item.reference);setBibleStoryTitle(item.title);}}><BookOpen/><div className="story-info"><b>{item.title}</b><small>{item.reference} · {item.book}</small><p className="story-excerpt">{item.summary}</p></div><span className="planned">Select</span></button>)}</div>
            <h2 style={{marginTop:24}}>Other suggested Bible stories</h2><div className="story-list">{BIBLE_STORY_PRESETS.filter(item=>!item.category.startsWith("Christmas")).map(item=><button type="button" className="story-row" key={item.title} onClick={()=>{setBiblePresetTitle(item.title);setBibleBook(item.book);setBibleReference(item.reference);setBibleStoryTitle(item.title);}}><BookOpen/><div className="story-info"><b>{item.title}</b><small>{item.reference}</small></div><span className="planned">Select</span></button>)}</div>
            <h2 style={{marginTop:24}}>Protestant canon · 66 books</h2><p className="page-subtitle">Old Testament (39) and New Testament (27). Select a book to enter another passage.</p><div className="idea-filters">{PROTESTANT_BIBLE_BOOKS.map(book=><button key={book} className={bibleBook===book?"filter-chip selected":"filter-chip"} onClick={()=>{setBibleBook(book);setBiblePresetTitle("");setBibleReference("");}}>{book}</button>)}</div>
          </section></div>
          <div className="preview"><span>ACCURACY REVIEW REQUIRED</span> AI can make mistakes. No script is labelled verified until its cited verses have been checked against a trusted Protestant Bible translation. This is a story-production aid, not a replacement for Scripture.</div>
        </> : active==="stories" ? <><div className="page-head"><div><div className="eyebrow">YOUR CONTENT</div><h1>{t.stories}</h1></div><button className="primary" onClick={openNew}><Plus size={17}/>{t.create}</button></div><div className="toolbar"><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t.search}/></div>{filtered.length? <div className="story-list">{filtered.map(s=><div className="story-row" key={s.id}><BookOpen/><div className="story-info"><b>{s.title}</b><small>{s.language} · {s.date} · {s.script.trim()?s.script.trim().split(/\s+/).length+" words":"No script yet"}</small>{s.script.trim()&&<p className="story-excerpt">{s.script.slice(0,180)}{s.script.length>180?"…":""}</p>}</div><span className="planned">{s.status}</span><button className="story-action" title="Edit story" onClick={()=>openEdit(s)}><Pencil size={15}/></button><button className="story-action danger" title="Delete story" onClick={()=>deleteStory(s.id)}><Trash2 size={15}/></button></div>)}</div>:<div className="empty"><BookOpen size={38}/><b>{t.empty}</b><button className="secondary" onClick={openNew}>{t.create}</button></div>}</> : active==="writer" ? <><div className="page-head"><div><div className="eyebrow">STRUCTURED STORY DEVELOPMENT</div><h1>Script Writer</h1><p className="page-subtitle">Generate original stories, preschool nursery rhymes and kids poems with scene directions and original music cues.</p></div></div><div className="writer-layout"><section className="panel writer-brief"><h2>Story brief</h2><label>Story title</label><input className="field" value={writerTitle} onChange={e=>setWriterTitle(e.target.value)} placeholder="Give your story a working title" maxLength={160}/><label>Premise / what happens?</label><textarea className="field writer-premise" value={writerPremise} onChange={e=>setWriterPremise(e.target.value)} placeholder="Describe the main character, their goal, the obstacle and what is at stake…"/><div className="writer-options"><div><label>Genre</label><select className="field" value={writerGenre} onChange={e=>setWriterGenre(e.target.value)}>{["Drama","Bible Story","Mystery","Thriller","Inspiration","Comedy","Adventure","Documentary","Minecraft Adventure","Survival Challenge","Big Challenge","Kindness","Kids Learning","Kids Poems","Animated Action"].map(x=><option key={x}>{x}</option>)}</select></div><div><label>Language</label><select className="field" value={writerLanguage} onChange={e=>setWriterLanguage(e.target.value)}><option>English</option><option>Urdu</option><option>English + Urdu</option></select></div><div><label>Scenes</label><select className="field" value={writerScenes} onChange={e=>setWriterScenes(e.target.value)}>{["3","4","5","6"].map(x=><option key={x} value={x}>{x} scenes</option>)}</select></div><div><label>Format</label><select className="field" value={writerFormat} onChange={e=>setWriterFormat(e.target.value)}><option>Long-form</option><option>YouTube Short</option></select></div></div><div className="studio-actions writer-generate"><button className="secondary" onClick={buildOutline} disabled={!writerTitle.trim()||!writerPremise.trim()}><FilePenLine size={16}/>Build outline</button><button className="primary" onClick={generateAiScript} disabled={!writerTitle.trim()||!writerPremise.trim()||writerGenerating}>{writerGenerating?"Generating…":"Generate AI script"}</button></div>{writerError&&<div className="writer-error">{writerError}</div>}</section><section className="panel writer-result"><div className="panel-head"><div><h2>Script outline</h2><p>Generated from your brief; edit every line.</p></div></div><textarea className="field writer-output" value={writerOutput} onChange={e=>setWriterOutput(e.target.value)} placeholder="Your editable scene-by-scene outline will appear here…"/><div className="writer-save-row"><span className="muted">{writerOutput.trim()?writerOutput.trim().split(/\s+/).length+" words":"No outline yet"}</span><button className="primary" onClick={saveWriterDraft} disabled={!writerTitle.trim()||!writerOutput.trim()}><Save size={16}/>Save to Story Library</button></div></section></div></> : active==="ideas" ? <><div className="page-head"><div><div className="eyebrow">CURATED STARTING POINTS</div><h1>Story Ideas</h1><p className="page-subtitle">Choose a premise, then turn it into an editable draft.</p></div></div><div className="idea-toolbar"><div className="toolbar"><Search size={17}/><input value={ideaSearch} onChange={e=>setIdeaSearch(e.target.value)} placeholder="Search ideas, themes or genres…"/></div><div className="idea-filters">{["All",...Array.from(new Set(IDEA_BANK.map(idea=>idea.category)))].map(category=><button key={category} className={ideaCategory===category?"filter-chip selected":"filter-chip"} onClick={()=>setIdeaCategory(category)}>{category}</button>)}</div></div><div className="idea-grid">{filteredIdeas.map((idea,index)=><article className="idea-card" key={idea.title}><div className="idea-cover" style={{backgroundImage:`linear-gradient(180deg,rgba(15,17,21,.04),rgba(15,17,21,.82)),url("${CATEGORY_IMAGES[idea.category] || CATEGORY_IMAGES["Mystery"]}")`}} role="img" aria-label={idea.category+" category artwork"}><span>{idea.category}</span></div><div className="idea-card-top"><span className="idea-category">{idea.category}</span><span className="idea-number">{String(index+1).padStart(2,"0")}</span></div><h2>{idea.title}</h2><p>{idea.hook}</p><div className="idea-beats"><b>STORY DIRECTION</b><ol>{idea.beats.split("|").map((beat,i)=><li key={i}>{beat}</li>)}</ol></div><button className="primary" onClick={()=>useIdea(idea)}><Plus size={16}/>Use this idea</button></article>)}</div>{filteredIdeas.length===0&&<div className="empty"><Lightbulb size={34}/><b>No matching ideas found.</b><button className="secondary" onClick={()=>{setIdeaSearch("");setIdeaCategory("All")}}>Clear filters</button></div>}<div className="preview"><span>CURATED IDEA BANK</span> These are built-in writing prompts, not AI-generated content. You can edit every premise after adding it to your Story Library.</div></> : active==="voice" ? <>
          <div className="page-head"><div><div className="eyebrow">NARRATION WORKSPACE</div><h1>Voice Studio</h1><p className="page-subtitle">Preview narration using voices available on this device. No external AI voice service is connected.</p></div></div>
          <div className="writer-layout"><section className="panel writer-brief"><h2>Voice settings</h2><label>Language</label><select className="field" value={voiceLanguage} onChange={e=>setVoiceLanguage(e.target.value)}><option>English</option><option>Urdu</option></select><label>Available device voice</label><select className="field" value={voiceName} onChange={e=>setVoiceName(e.target.value)}><option value="">Automatic voice</option>{availableVoices.filter(v=>voiceLanguage==="Urdu"?v.lang.toLowerCase().startsWith("ur"):v.lang.toLowerCase().startsWith("en")).map(v=><option key={v.name} value={v.name}>{v.name} · {v.lang}</option>)}</select><label>Speed: {voiceRate.toFixed(1)}x</label><input className="field" type="range" min="0.6" max="1.4" step="0.1" value={voiceRate} onChange={e=>setVoiceRate(Number(e.target.value))}/><label>Pitch: {voicePitch.toFixed(1)}</label><input className="field" type="range" min="0.7" max="1.3" step="0.1" value={voicePitch} onChange={e=>setVoicePitch(Number(e.target.value))}/><div className="preview"><span>DEVICE VOICES</span>{availableVoices.length} voices detected by this browser.</div></section><section className="panel writer-result"><div className="panel-head"><div><h2>Narration text</h2><p>Paste a script or load one from your Story Library.</p></div></div><select className="field" value="" onChange={e=>{const s=stories.find(x=>String(x.id)===e.target.value);if(s){setVoiceText(s.script);setVoiceLanguage(s.language.toLowerCase().includes("urdu")?"Urdu":"English");}}}><option value="">Load saved story…</option>{stories.map(s=><option key={s.id} value={String(s.id)}>{s.title}</option>)}</select><textarea className="field writer-output" value={voiceText} onChange={e=>setVoiceText(e.target.value)} placeholder="Paste your narration script here…"/><div className="writer-save-row"><span className="muted">{voiceStatus}</span><div className="studio-actions"><button className="secondary" onClick={stopPreview}>Stop</button><button className="primary" onClick={speakPreview} disabled={!voiceText.trim()}>Play preview</button></div></div><small className="modal-note">Browser speech previews are not downloadable audio files. Urdu voice availability depends on voices installed in Windows / your browser.</small></section></div>
        </> : active==="videos" ? <>
          <div className="page-head"><div><div className="eyebrow">CLOUD VIDEO PRODUCTION</div><h1>Video Studio</h1><p className="page-subtitle">Render story videos with an original synthesized background music bed, then preview or download your production.</p></div></div>
          <section className="panel"><div className="panel-head"><div><h2>Choose a story</h2><p>Build a video from your saved Story Library script.</p></div></div><select className="field" value={videoStoryId || (stories[0]?String(stories[0].id):"")} onChange={e=>{setVideoStoryId(e.target.value);setRenderedVideoUrl("");setThumbnailUrl("");setVideoProgress(0);}}><option value="">Select a story…</option>{stories.map(s=><option key={s.id} value={String(s.id)}>{s.title}</option>)}</select>{selectedVideoStory ? <><div className="story-production-head"><div><b>{selectedVideoStory.title}</b><small>{selectedVideoStory.language} · {selectedVideoStory.script.trim().split(/\s+/).filter(Boolean).length} words · {videoScenes.length||1} detected scenes</small></div><div className="studio-actions"><select className="field" style={{maxWidth:190}} value={musicMood} onChange={e=>setMusicMood(e.target.value)} aria-label="Background music style"><option>Playful Kids</option><option>Gentle Lullaby</option><option>Adventure</option><option>Calm Piano</option></select><button className="secondary" onClick={exportCaptions} disabled={!selectedVideoStory.script.trim()}>Export subtitles (.srt)</button><button className="primary" onClick={renderBrowserVideo} disabled={videoRendering||!selectedVideoStory.script.trim()}>{videoRendering?"Rendering "+videoProgress+"%":"Create free video"}</button></div></div>
            <div className="panel" style={{marginTop:16}}>
              <div className="panel-head"><div><h2>Production queue</h2><p>Add secure production tasks for this saved story. Queue status refreshes automatically every 8 seconds. A compatible cloud worker must be online to process jobs.</p></div><button className="secondary" onClick={refreshProductionJobs} disabled={jobsLoading}>{jobsLoading?"Refreshing…":"Refresh queue"}</button></div>
              <div className="studio-actions" style={{flexWrap:"wrap"}}>
                {(["visuals","voice","long_video","shorts","thumbnail"] as const).map(type=><button key={type} className="secondary" onClick={()=>queueProductionJob(type)} disabled={!!queueingType||!selectedVideoStory.script.trim()}>{queueingType===type?"Adding…":"Queue "+({visuals:"visuals",voice:"voice",long_video:"long video",shorts:"shorts",thumbnail:"thumbnail"}[type])}</button>)}
              </div>
              {jobError&&<div className="writer-error" role="alert">{jobError}</div>}
              <div className="story-list" style={{marginTop:14}}>
                {productionJobs.length===0?<div className="empty" style={{margin:0,padding:24}}><b>{jobsLoading?"Loading production jobs…":"No production jobs queued yet."}</b><small>Choose a task above to add it to the secure queue.</small></div>:productionJobs.map(job=><div className="story-row" key={job.id}>
                  <div className="story-info"><b>{String(job.job_type ?? "production").replace("_"," ").toUpperCase()} · {job.story_title||"Story"}</b><small>{job.status.toUpperCase()} · {job.progress}% · {new Date(job.created_at).toLocaleString()}</small>{job.error_message&&<small style={{color:"#e49a9a"}}>{job.error_message}</small>}</div>
                  <span className="planned">{job.status}</span>
                  {job.status==="queued"&&<button className="story-action danger" title="Cancel queued job" onClick={()=>cancelQueuedJob(job.id)}><X size={15}/></button>}
                </div>)}
              </div>
            </div>
            <div className="storyboard">{(videoScenes.length?videoScenes:[selectedVideoStory.script]).map((scene,i)=><article className="scene-card" key={i}><span>SCENE {String(i+1).padStart(2,"0")}</span><p>{scene.slice(0,700)}{scene.length>700?"…":""}</p><small>Animated title and scene card · subtitles can be exported separately</small></article>)}</div>
            {videoRendering&&<div className="preview"><span>VIDEO RENDERING · {videoProgress}%</span><div style={{height:7,background:"#343943",borderRadius:8,overflow:"hidden",marginTop:9}}><div style={{height:"100%",width:videoProgress+"%",background:"#c5a059",transition:"width .2s"}}/></div></div>}
            {videoError&&<div className="writer-error" role="alert">{videoError}</div>}
            {(renderedVideoUrl||thumbnailUrl)&&<div className="panel" style={{marginTop:18}}><div className="panel-head"><div><h2>{renderedVideoUrl?"Your video is ready":"Thumbnail preview ready"}</h2><p>{renderedVideoUrl?"Free browser render · WebM video · PNG thumbnail":"Video rendering is still in progress; the thumbnail is ready."}</p></div></div>{renderedVideoUrl&&<video controls playsInline src={renderedVideoUrl} style={{width:"100%",maxHeight:460,background:"#090b0f",borderRadius:9}}/>}<div className="studio-actions" style={{marginTop:14}}>{renderedVideoUrl&&<button className="primary" onClick={downloadRenderedVideo}>Download video (.webm)</button>}{thumbnailUrl&&<button className="secondary" onClick={downloadThumbnail}>Download thumbnail (.png)</button>}</div></div>}
          </> : <div className="empty"><Film size={34}/><b>Create a story script first.</b><button className="secondary" onClick={()=>setActive("writer")}>Open Script Writer</button></div>}</section><div className="preview"><span>FREE RENDER ENGINE</span> The browser storyboard preview is not an AI-generated film. Actual MP4 generation requires a connected cloud video provider and an available worker. Do not treat a queued job or a small media file as a finished video until playback is verified.</div>
        </> : active==="media" ? <>
          <div className="page-head"><div><div className="eyebrow">YOUR GENERATED ASSETS</div><h1>Media Library</h1><p className="page-subtitle">Private workspace storage for videos, narration audio and thumbnails generated by your production queue.</p></div><button className="secondary" onClick={()=>{setMediaLoading(true);getMediaAssets().then(setMediaAssets).catch(error=>setMediaError(error instanceof Error?error.message:"Unable to refresh media library.")).finally(()=>setMediaLoading(false));}}>Refresh library</button></div>
          {mediaError&&<div className="writer-error" role="alert">{mediaError}</div>}
          {mediaPreview&&<section className="panel" style={{marginBottom:18}}><div className="panel-head"><div><h2>{mediaPreview.name}</h2><p>Private media preview</p></div><button className="story-action" onClick={()=>{URL.revokeObjectURL(mediaPreview.url);setMediaPreview(null);}}><X size={16}/></button></div>{mediaPreview.type.startsWith("video/")?<video controls playsInline src={mediaPreview.url} style={{width:"100%",maxHeight:460,background:"#090b0f",borderRadius:9}}/>:mediaPreview.type.startsWith("audio/")?<audio controls src={mediaPreview.url} style={{width:"100%"}}/>:<img src={mediaPreview.url} alt={mediaPreview.name} style={{width:"100%",maxHeight:460,objectFit:"contain",background:"#090b0f",borderRadius:9}}/>}<div className="studio-actions" style={{marginTop:12}}><a className="primary" href={mediaPreview.url} download={mediaPreview.name}>Download asset</a></div></section>}
          <section className="panel"><div className="panel-head"><div><h2>Stored assets</h2><p>{mediaAssets.length} assets · private workspace</p></div></div>{mediaLoading?<div className="empty">Loading media library…</div>:mediaAssets.length?<div className="story-list">{mediaAssets.map(asset=><div className="story-row" key={asset.id}><Clapperboard/><div className="story-info"><b>{asset.file_name}</b><small>{asset.mime_type} · {(Number(asset.file_size)/1024/1024).toFixed(2)} MB · {new Date(asset.created_at).toLocaleString()}</small></div><button className="secondary" onClick={()=>openMediaAsset(asset)}>Preview / Download</button></div>)}</div>:<div className="empty"><Film size={34}/><b>No generated media yet.</b><small>Queue a video, voice or thumbnail job in Video Studio. Completed files will appear here.</small><button className="secondary" onClick={()=>setActive("videos")}>Open Video Studio</button></div>}</section>
        </> : active==="settings" ? <>
          <div className="page-head"><div><div className="eyebrow">SECURE SOCIAL CONNECTIONS</div><h1>Connected Accounts</h1><p className="page-subtitle">Manage multiple channels and social profiles from one private workspace.</p></div></div>
          <div className="preview"><span>ACCOUNT SECURITY</span> Public registration is disabled. Social account tokens will be stored server-side only; passwords and access tokens are never requested in this screen.</div>
          <div className="panel" style={{marginBottom:18}}>
            <div className="panel-head"><div><h2>Optional Kaggle Worker</h2><p>Legacy fallback for notebook-based experiments; not required for the intended cloud-first workflow.</p></div><span className={kaggleStatus?.connected?"planned":"idea-category"}>{kaggleStatus?.connected?"CONNECTED":kaggleStatus?.configured?"CHECK NEEDED":"NOT CONFIGURED"}</span></div>
            <p>{kaggleLoading?"Checking Kaggle API authentication…":kaggleStatus?.connected?"Kaggle API authentication succeeded. GPU availability still needs to be checked inside a Kaggle notebook.":kaggleStatus?.status==="not_configured"?"Add KAGGLE_API_TOKEN to the backend service environment.":kaggleError||"Kaggle API authentication could not be confirmed. Check the token and retry."}</p>
            <div className="studio-actions"><button className="secondary" onClick={()=>{setKaggleLoading(true);setKaggleError("");getKaggleConnectionStatus().then(setKaggleStatus).catch(error=>setKaggleError(error instanceof Error?error.message:"Unable to check Kaggle connection.")).finally(()=>setKaggleLoading(false));}} disabled={kaggleLoading}>{kaggleLoading?"Checking…":"Check Kaggle connection"}</button><a className="secondary" href="https://www.kaggle.com/code" target="_blank" rel="noreferrer">Open Kaggle Notebooks</a><a className="secondary" href="https://github.com/Rickyibsam/noshaabstudio/blob/feature/kaggle-video-engine-prototype/kaggle/noshaabstudio_wan_t2v.ipynb" target="_blank" rel="noreferrer">View video engine notebook</a></div><small className="modal-note">Open-model prototype: Wan 2.1 T2V 1.3B. The notebook currently runs in Kaggle manually; direct web-app generation is not connected yet.</small>
            <small className="modal-note">The API token is kept on the backend. This check does not start a GPU session or spend credits. Kaggle free GPU sessions are time-limited and availability is not guaranteed.</small>
          </div>

          {connectionsError && <div className="writer-error">{connectionsError}</div>}
          {connectionMessage && <div className="writer-error" role="alert">{connectionMessage}</div>}
          {connectionsLoading ? <div className="empty">Checking your connected accounts…</div> : <div className="idea-grid social-grid">
            {[
              {id:"youtube",name:"YouTube",description:"Connect multiple YouTube channels for publishing and channel analytics.",detail:"Google OAuth · YouTube Data API"},
              {id:"facebook",name:"Facebook Pages",description:"Connect multiple Facebook Pages you manage.",detail:"Meta OAuth · Page publishing permissions"},
              {id:"instagram",name:"Instagram",description:"Connect Instagram Business or Creator profiles linked to Facebook Pages.",detail:"Meta OAuth · Professional accounts only"},
              {id:"bilibili",name:"Bilibili",description:"Connect Bilibili creator accounts for video distribution.",detail:"Bilibili Open Platform · developer approval may be required"},
              {id:"tiktok",name:"TikTok",description:"Connect multiple TikTok creator accounts for profile access and approved publishing workflows.",detail:"TikTok Login Kit · user.info.basic"}
            ].map(platform => {
              const accounts = connectedAccounts.filter(account => account.provider.toLowerCase()===platform.id || (platform.id==="facebook" && account.provider.toLowerCase()==="meta_facebook") || (platform.id==="instagram" && account.provider.toLowerCase()==="meta_instagram"));
              return <article className="idea-card social-card" key={platform.id}>
                <div className="idea-card-top"><span className="idea-category">{platform.detail}</span><span className="idea-number">{accounts.length} CONNECTED</span></div>
                <h2>{platform.name}</h2><p>{platform.description}</p>
                {accounts.length ? <div className="connected-account-list">{accounts.map(account=><div className="connected-account" key={account.id}><b>{account.account_name || account.channel_title || account.username || account.external_account_id || "Connected account"}</b><span className="planned">{account.status}</span></div>)}</div> : <div className="preview"><span>NOT CONNECTED</span>No account authorization is stored for this platform yet.</div>}
                <button className="secondary social-connect" onClick={()=>connectSocialAccount(platform.id as "youtube"|"facebook"|"instagram"|"bilibili"|"tiktok")} disabled={connectingPlatform===platform.id || platform.id==="bilibili"}>{connectingPlatform===platform.id?"Connecting…":platform.id==="bilibili"?"Bilibili app approval required":"Connect "+platform.name}</button>
                <small className="modal-note">Multiple accounts supported · {platform.detail}. {platform.id==="bilibili"?"Bilibili requires an approved Open Platform application.":platform.id==="tiktok"?"TikTok developer approval and Login Kit credentials are required; each authorized profile is stored separately.":"Use Connect to authorize another account; each channel or Page is stored independently."}</small>
              </article>;
            })}
          </div>}
          <div className="preview"><span>SECURE CONNECTION DESIGN</span> Each platform account will be stored separately under your private workspace. Disconnecting one account will not affect other accounts or platforms.</div>
        </> : active==="publisher" ? <>
          <div className="page-head"><div><div className="eyebrow">HUMAN-APPROVED DISTRIBUTION</div><h1>Publisher</h1><p className="page-subtitle">AI prepares the video and metadata. Nothing uploads until you review and approve the exact publishing request.</p></div><button className="secondary" onClick={()=>{setPublishLoading(true);Promise.all([getMediaAssets(),getConnectedAccounts(),getPublishReviews(),getRightsAssets()]).then(([assets,accounts,reviews,rights])=>{setMediaAssets(assets);setConnectedAccounts(accounts);setPublishReviews(reviews);setRightsAssets(rights);}).catch(error=>setPublishError(error instanceof Error?error.message:"Unable to refresh publishing workspace.")).finally(()=>setPublishLoading(false));}} disabled={publishLoading}>{publishLoading?"Refreshing…":"Refresh"}</button></div>
          <div className="preview"><span>MANDATORY REVIEW GATE</span> No upload occurs when a video is generated or submitted. Only a workspace owner can approve a request and trigger its YouTube upload.</div>
          {publishError&&<div className="writer-error" role="alert">{publishError}</div>}
          {publishMessage&&<div className="preview"><span>STATUS</span>{publishMessage}</div>}
          {mediaPreview&&<section className="panel" style={{marginBottom:18}}><div className="panel-head"><div><h2>Review video preview</h2><p>{mediaPreview.name}</p></div><button className="secondary" onClick={()=>{URL.revokeObjectURL(mediaPreview.url);setMediaPreview(null);}}>Close preview</button></div><video controls playsInline src={mediaPreview.url} style={{width:"100%",maxHeight:460,background:"#090b0f",borderRadius:9}}/></section>}
          <section className="panel">
            <div className="panel-head"><div><h2>Prepare a YouTube publishing request</h2><p>Choose a generated video from your private Media Library.</p></div><button className="secondary" onClick={generatePublishMetadata} disabled={publishMetadataLoading||!publishAssetId}>{publishMetadataLoading?"Generating…":"Generate SEO with AI"}</button></div>
            <label>Video asset</label>
            <select className="field" value={publishAssetId} onChange={e=>{const id=e.target.value;setPublishAssetId(id);const asset=mediaAssets.find(item=>item.id===id);const story=stories.find(item=>String(item.id)===String(asset?.story_id));if(story)setPublishTitle(story.title);}}>
              <option value="">Select a generated video…</option>
              {mediaAssets.filter(asset=>asset.mime_type==="video/mp4"||asset.mime_type==="video/webm").map(asset=><option key={asset.id} value={asset.id}>{asset.file_name} · {(Number(asset.file_size)/1024/1024).toFixed(1)} MB</option>)}
            </select>
            <label>Rights record (required)</label>
            <select className="field" value={publishSourceAssetId} onChange={e=>setPublishSourceAssetId(e.target.value)}>
              <option value="">Select a cleared rights record…</option>
              {rightsAssets.filter(asset=>asset.clearance.cleared && asset.allowed_platforms.includes("youtube")).map(asset=><option key={asset.id} value={asset.id}>{asset.title} · {asset.rights_status.replace(/_/g," ")}</option>)}
            </select>
            {!rightsAssets.some(asset=>asset.clearance.cleared && asset.allowed_platforms.includes("youtube"))&&<small className="modal-note">No cleared rights records are available. Open Rights Desk and register your original or licensed source first.</small>}
            <label>YouTube channel</label>
            <select className="field" value={publishIntegrationId} onChange={e=>setPublishIntegrationId(e.target.value)}>
              <option value="">Select connected YouTube channel…</option>
              {connectedAccounts.filter(account=>account.provider==="youtube"&&account.status==="connected").map(account=><option key={account.id} value={account.id}>{account.channel_title||account.account_name||account.external_account_id}</option>)}
            </select>
            <label>Video title (max 100 characters)</label>
            <input className="field" maxLength={100} value={publishTitle} onChange={e=>setPublishTitle(e.target.value)} placeholder="Enter your YouTube title"/>
            <label>Description (max 5,000 characters)</label>
            <textarea className="field" maxLength={5000} value={publishDescription} onChange={e=>setPublishDescription(e.target.value)} placeholder="Video description, credits, links and context…"/>
            <label>Tags (comma separated)</label>
            <input className="field" value={publishTags} onChange={e=>setPublishTags(e.target.value)} placeholder="story, animation, education"/>
            <div className="studio-actions" style={{flexWrap:"wrap"}}>
              <label style={{flex:1,minWidth:180}}>Visibility<select className="field" value={publishPrivacy} onChange={e=>setPublishPrivacy(e.target.value as "private"|"unlisted"|"public")}><option value="private">Private</option><option value="unlisted">Unlisted</option><option value="public">Public</option></select></label>
              <label style={{flex:1,minWidth:220}}>Scheduled publish time (optional)<input className="field" type="datetime-local" value={publishSchedule} onChange={e=>setPublishSchedule(e.target.value)}/></label>
            </div>
            <label className="task"><input type="checkbox" checked={publishMadeForKids} onChange={e=>setPublishMadeForKids(e.target.checked)}/> Made for kids (set accurately for this video)</label>
            <div className="studio-actions"><button className="primary" onClick={submitPublishReview} disabled={publishBusyId==="create"||!publishAssetId||!publishSourceAssetId||!publishIntegrationId||!publishTitle.trim()}>{publishBusyId==="create"?"Submitting…":"Submit for review"}</button></div>
            <small className="modal-note">Scheduled YouTube videos are held private until the selected publish time, then become public. Choose Public visibility when scheduling. Your approval is still required before upload.</small>
          </section>
          <section className="panel" style={{marginTop:18}}>
            <div className="panel-head"><div><h2>Publishing review queue</h2><p>{publishReviews.length} requests · newest first</p></div></div>
            {publishLoading?<div className="empty">Loading review queue…</div>:publishReviews.length?<div className="story-list">{publishReviews.map(review=><div className="story-row" key={review.id}>
              <div className="story-info"><b>{review.title}</b><small>{review.file_name||"Video asset"} · {review.account_name||"YouTube channel"} · {review.privacy_status.toUpperCase()}{review.scheduled_at?" · Scheduled "+new Date(review.scheduled_at).toLocaleString():""}</small><small>Status: {String(review.status ?? "unknown").replace("_"," ").toUpperCase()} · Audience: {review.made_for_kids?"Made for kids":"Not marked for kids"}</small><small>{review.description||"No description provided."}</small><small>Tags: {review.tags?.length?review.tags.join(", "):"None"}</small>{review.failure_reason&&<small style={{color:"#e49a9a"}}>{review.failure_reason}</small>}{review.published_url&&<a href={review.published_url} target="_blank" rel="noreferrer">Open on YouTube</a>}</div>
              <div className="studio-actions">{mediaAssets.find(asset=>asset.id===review.media_asset_id)&&<button className="secondary" onClick={()=>openMediaAsset(mediaAssets.find(asset=>asset.id===review.media_asset_id)!)}>Preview video</button>}{review.status==="pending_review"&&<><button className="primary" onClick={()=>approvePublishingReview(review.id)} disabled={!!publishBusyId}>{publishBusyId===review.id?"Uploading…":"Approve & upload"}</button><button className="secondary" onClick={()=>rejectPublishingReview(review.id)} disabled={!!publishBusyId}>Reject</button></>}</div>
              {review.status==="failed"&&<button className="secondary" onClick={()=>approvePublishingReview(review.id)} disabled={!!publishBusyId}>{publishBusyId===review.id?"Retrying…":"Review & retry upload"}</button>}
            </div>)}</div>:<div className="empty"><Youtube size={32}/><b>No publishing requests yet.</b><small>Generate a video, select it above, and submit it for your review.</small></div>}
          </section>
        </> : active==="analytics" ? <>
          <div className="page-head"><div><div className="eyebrow">CHANNEL PERFORMANCE</div><h1>YouTube Analytics</h1><p className="page-subtitle">Review daily channel performance and use the results to improve future content. YouTube Analytics data can lag by 48–72 hours and some metrics may be unavailable for smaller channels.</p></div></div>
          {analyticsError&&<div className="writer-error" role="alert">{analyticsError}</div>}
          <section className="panel">
            <div className="panel-head"><div><h2>Report filters</h2><p>Select a connected channel and reporting period.</p></div></div>
            <label>YouTube channel</label>
            <select className="field" value={analyticsIntegrationId} onChange={e=>setAnalyticsIntegrationId(e.target.value)}>
              <option value="">Select YouTube channel…</option>
              {connectedAccounts.filter(account=>account.provider==="youtube"&&account.status==="connected").map(account=><option key={account.id} value={account.id}>{account.channel_title||account.account_name||account.external_account_id}</option>)}
            </select>
            <div className="studio-actions" style={{flexWrap:"wrap"}}>
              <label style={{flex:1,minWidth:180}}>Start date<input className="field" type="date" value={analyticsStartDate} onChange={e=>setAnalyticsStartDate(e.target.value)}/></label>
              <label style={{flex:1,minWidth:180}}>End date<input className="field" type="date" value={analyticsEndDate} onChange={e=>setAnalyticsEndDate(e.target.value)}/></label>
              <button className="primary" onClick={loadAnalyticsReport} disabled={analyticsLoading||!analyticsIntegrationId}>{analyticsLoading?"Loading…":"Load analytics"}</button>
            </div>
          </section>
          {analyticsReport&&(()=>{
            const headers=analyticsReport.columnHeaders||[];
            const rows=analyticsReport.rows||[];
            const index=(name:string)=>headers.findIndex(header=>header.name===name);
            const total=(name:string)=>{const i=index(name);return i<0?"Not available":rows.reduce((sum,row)=>sum+Number(row[i]||0),0).toLocaleString();};
            const avg=(name:string)=>{const i=index(name);if(i<0||!rows.length)return "Not available";return Math.round(rows.reduce((sum,row)=>sum+Number(row[i]||0),0)/rows.length).toLocaleString();};
            const avgPercent=(name:string)=>{const i=index(name);if(i<0||!rows.length)return "Not available";return (rows.reduce((sum,row)=>sum+Number(row[i]||0),0)/rows.length).toFixed(1)+"%";};
            return <><section className="stats"><Stat icon={Activity} label="Views" value={total("views")} note="Selected reporting period"/><Stat icon={Activity} label="Engaged views" value={total("engagedViews")} note="Views past the first frame or play action"/><Stat icon={Activity} label="Watch minutes" value={total("estimatedMinutesWatched")} note="Estimated minutes watched"/><Stat icon={Activity} label="Average view duration" value={avg("averageViewDuration")+" sec"} note="Daily average of returned values"/><Stat icon={Activity} label="Average viewed" value={avgPercent("averageViewPercentage")} note="Daily average of returned values"/><Stat icon={Youtube} label="Net subscribers" value={String(Number(total("subscribersGained")==="Not available"?0:total("subscribersGained"))-Number(total("subscribersLost")==="Not available"?0:total("subscribersLost")))} note="Gained minus lost"/></section>
              <section className="panel"><div className="panel-head"><div><h2>Daily performance</h2><p>{rows.length} reporting days returned by YouTube</p></div></div>{rows.length?<div style={{overflowX:"auto"}}><table className="data-table"><thead><tr>{headers.map((header,i)=><th key={i}>{header.name}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((value,j)=><td key={j}>{String(value)}</td>)}</tr>)}</tbody></table></div>:<div className="empty">No analytics rows were returned for this period.</div>}</section>
              <section className="panel" style={{marginTop:18}}><div className="panel-head"><div><h2>Top videos</h2><p>Ranked by views for the selected period · up to 50 results</p></div></div>{videoAnalyticsReport?.rows?.length?<div style={{overflowX:"auto"}}><table className="data-table"><thead><tr><th>Video</th>{(videoAnalyticsReport.columnHeaders||[]).filter(header=>header.name!=="video").map((header,i)=><th key={i}>{header.name}</th>)}</tr></thead><tbody>{videoAnalyticsReport.rows.map((row,i)=>{const videoIndex=(videoAnalyticsReport.columnHeaders||[]).findIndex(header=>header.name==="video");const videoId=String(row[videoIndex>=0?videoIndex:0]||"");const video=videoAnalyticsReport.videoDetails?.find(item=>item.id===videoId);return <tr key={i}><td><a href={"https://www.youtube.com/watch?v="+encodeURIComponent(videoId)} target="_blank" rel="noreferrer">{video?.title||videoId}</a></td>{row.map((value,j)=>j===videoIndex?null:<td key={j}>{String(value)}</td>)}</tr>;})}</tbody></table></div>:<div className="empty">No video-level analytics rows were returned for this period.</div>}</section></>;
          })()}
        </> : <div className="module"><div className="eyebrow">NOSHAABSTUDIO MODULE</div><h1>{titleText}</h1><p>Workspace preferences and integrations will be expanded in this section.</p><div className="preview">STORY LIBRARY · SCRIPT WRITER · BROWSER VOICE PREVIEW · STORYBOARD EXPORT AVAILABLE</div></div>}
        <footer>NOSHAABSTUDIO · YOUTUBE STORIES WORKSPACE <span>v0.4.0 · STORY PRODUCTION WORKSPACE · <a href="https://coverr.co/?utm_source=noshaabstudio&utm_medium=referral&utm_campaign=api" target="_blank" rel="noreferrer">Videos by Coverr</a></span></footer>
      </div>
    </main>
    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}><div className="modal story-modal"><div className="modal-head"><div><small>STORY LIBRARY</small><h2>{editingId===null?t.create:"Edit story"}</h2></div><button className="icon-btn" onClick={()=>setModal(false)}><X/></button></div><label>{t.title}</label><input className="field" value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. The Lantern in the Rain" maxLength={160}/><label>{t.language}</label><select className="field" value={storyLang} onChange={e=>setStoryLang(e.target.value)}><option>English</option><option>Urdu</option><option>English + Urdu</option></select><label>Story script / notes</label><textarea className="field script-field" value={script} onChange={e=>setScript(e.target.value)} placeholder="Write your story, scene outline, narration or notes here…"/><div className="modal-actions"><button className="secondary" onClick={()=>setModal(false)}>{t.cancel}</button><button className="primary" onClick={saveStory} disabled={!title.trim()}><Save size={16}/>{t.save}</button></div><small className="modal-note">Your drafts sync to your private Neon workspace. A local browser cache is also maintained.</small></div></div>}
  </div>;
}
function Stat({icon:Icon,label,value,note}:any){return <div className="stat-card"><div className="stat-top"><span>{label}</span><Icon size={18}/></div><strong>{value}</strong><small>{note}</small></div>}
function Quick({icon:Icon,title,onClick}:any){return <button className="quick" onClick={onClick}><span><Icon size={18}/></span><b>{title}</b><Plus size={15}/></button>}
