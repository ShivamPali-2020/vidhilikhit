import { i18nConfig } from "@/config/i18n.config";
import { JUMP_REFERRER_KEY } from "@/lib/insights/visits";

/**
 * The home address's script (`app/(language-redirect)/layout.tsx`, run before
 * anything is drawn): picks the visitor's language and jumps there:
 * 1. the language they chose last time (saved by the language switcher),
 * 2. otherwise their browser language if it's Hindi or Marathi,
 * 3. otherwise English.
 * Built from config, so adding a language needs no change here.
 *
 * The jump keeps the link's words and hash (`/?utm_source=instagram` →
 * `/en/?utm_source=instagram`), and keeps the site that sent them for the
 * next page (`JUMP_REFERRER_KEY`, "" when none), whose own referrer is this
 * page: Insights then counts where they really came from
 * (docs/dashboard/insights-tracking.md).
 */
export const languageRedirectScript = (): string => `(function(){try{
var c=${JSON.stringify({ locales: i18nConfig.locales, fallback: i18nConfig.defaultLocale, key: i18nConfig.storageKey, jump: JUMP_REFERRER_KEY })};
var saved=null;try{saved=localStorage.getItem(c.key);}catch(e){}
var pick=c.locales.indexOf(saved)>-1?saved:null;
if(!pick){var langs=navigator.languages||[navigator.language||""];
for(var i=0;i<langs.length&&!pick;i++){var l=String(langs[i]).slice(0,2).toLowerCase();if(c.locales.indexOf(l)>-1)pick=l;}}
try{sessionStorage.setItem(c.jump,document.referrer||"");}catch(e){}
location.replace("/"+(pick||c.fallback)+"/"+location.search+location.hash);
}catch(e){}})();`;
