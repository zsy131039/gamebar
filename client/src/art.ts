import {
  createElement,
  House,
  Users,
  Store,
  Trophy,
  Settings,
  History,
  ArrowRight,
  ArrowLeft,
  Check,
  Plus,
  Eye,
  EyeOff,
  CircleHelp,
  LockKeyhole,
  Mail,
  LogOut,
  RefreshCw,
  Coins,
  ShieldCheck,
  Crown,
  Clock3,
  Search,
  X,
  ChevronRight,
  UserRound,
  Flag,
  Spade,
  Bot,
  Volume2,
  VolumeX,
  Gamepad2,
} from 'lucide'
import type { Look } from '../../shared/src/protocol.ts'
const icons = {
  House,
  Users,
  Store,
  Trophy,
  Settings,
  History,
  ArrowRight,
  ArrowLeft,
  Check,
  Plus,
  Eye,
  EyeOff,
  CircleHelp,
  LockKeyhole,
  Mail,
  LogOut,
  RefreshCw,
  Coins,
  ShieldCheck,
  Crown,
  Clock3,
  Search,
  X,
  ChevronRight,
  UserRound,
  Flag,
  Spade,
  Bot,
  Volume2,
  VolumeX,
  Gamepad2,
}
export function icon(n: keyof typeof icons) {
  return createElement(icons[n]).outerHTML
}
export const brand = `<div class="brand"><svg viewBox="0 0 54 48" aria-hidden="true"><g transform="rotate(-14 21 26)"><rect x="3" y="7" width="34" height="36" rx="10" fill="#14594e"/><circle cx="14" cy="18" r="4" fill="#fff8de"/><circle cx="26" cy="30" r="4" fill="#fff8de"/></g><g transform="rotate(13 37 27)" stroke="#faf7ed" stroke-width="2.5"><rect x="20" y="12" width="31" height="31" rx="9" fill="#e76b46"/><circle cx="35.5" cy="27.5" r="4.7" fill="#fff8de"/></g></svg>同桌岛</div>`
export function face(model: string) {
  return `<g stroke="#253d37" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="#fff9e6">
 ${model === 'cat' ? '<path fill="#344842" d="M14 57 13 20Q14 15 36 31Q50 26 64 31Q86 15 87 20L86 57Z"/>' : model === 'bear' ? '<circle cx="24" cy="33" r="15" fill="#c08753"/><circle cx="76" cy="33" r="15" fill="#c08753"/>' : '<path d="M28 43Q12 5 29 4Q40 3 45 40M55 40Q60 3 71 4Q88 5 72 43"/><path stroke="#ffb396" stroke-width="6" d="m30 16 5 17m35-17-5 17"/>'}
 <path fill="${model === 'cat' ? '#344842' : model === 'bear' ? '#d49a65' : '#fff9e6'}" d="M10 62Q12 29 50 29Q88 29 90 62Q95 91 50 91T10 62Z"/>
 <g fill="${model === 'cat' ? '#fff9e6' : '#253d37'}" stroke="none"><ellipse cx="33" cy="59" rx="3" ry="4.3"/><ellipse cx="67" cy="59" rx="3" ry="4.3"/></g>
 <path stroke="${model === 'cat' ? '#fff9e6' : '#253d37'}" fill="none" d="M43 69Q46 73 50 67Q54 73 57 69M49 65h2l-1 1Z"/>
 <g fill="#f6a186" stroke="none"><ellipse cx="24" cy="70" rx="6" ry="3.8"/><ellipse cx="76" cy="70" rx="6" ry="3.8"/></g></g>`
}
export function avatar(l: Look) {
  if (l.model === 'F38' || l.model === 'M39') {
    const photo = import.meta.env.BASE_URL + 'wardrobe/' + l.model + '/head.webp'
    const key = encodeURIComponent(JSON.stringify(l))
    return `<img class="avatar" data-look="${key}" alt="人物头像" src="${photo}" style="background:${/^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#276959'}">`
  }
  return `<svg class="avatar" style="background:${/^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#276959'}" viewBox="-7 -3 114 110" aria-hidden="true">${face(l.model)}</svg>`
}
export function scene() {
  const grid = Array.from(
    { length: 9 },
    (_, i) => `<path d="M${89 + i * 42} ${292 + i * 3}l94 98M${89 + i * 11.75} ${292 + i * 12.25}l336 24"/>`,
  ).join('')
  const stones = [
    [2, 1],
    [3, 2],
    [4, 2],
    [4, 3],
    [3, 4],
    [4, 4],
    [5, 3],
    [5, 4],
    [6, 4],
    [5, 5],
    [6, 6],
    [6, 5],
    [2, 5],
    [7, 3],
    [3, 6],
  ]
  return `<svg class="scene" viewBox="0 0 620 494" aria-label="小兔和小猫在山间对弈" role="img">
 <defs><clipPath id="moon"><rect x="43" y="12" width="531" height="418" rx="203"/></clipPath>
 <linearGradient id="mist" x2="0" y2="1"><stop stop-color="#fae5b6"/><stop offset="1" stop-color="#fbf1d4"/></linearGradient>
 <linearGradient id="wood" x2="0" y2="1"><stop stop-color="#fce1a4"/><stop offset="1" stop-color="#efb665"/></linearGradient></defs>
 <g clip-path="url(#moon)">
 <rect width="600" height="450" fill="url(#mist)"/><circle cx="342" cy="108" r="62" fill="#f4865d"/>
 <path fill="#fff7dd" d="M61 97h130q6-17 26-9q19-28 41 0q18-4 22 9h50q7 5-1 8H61M363 128h24q8-10 19-6q17-24 39 0q16-5 19 6h54v8H363Z"/>
 <path fill="#a4c3a1" d="M0 221Q88 166 163 199C272 224 305 114 357 157Q407 199 455 167T600 93V455H0"/>
 <path fill="#6b9c80" d="M0 147Q98 121 256 238Q347 286 429 204Q537 124 600 193V444H0"/>
 <path fill="#347668" d="M-25 170Q183 255 262 298T613 190V471H0"/>
 <path fill="none" stroke="#3e584a" stroke-width="2.5" stroke-linecap="round" d="M380 53q8-2 13 5q3-9 14-9M413 76q6-2 10 4q3-6 9-6"/>
 </g>
 <g fill="#286053" transform="translate(54 231) rotate(-16)">
 <path d="M-4 99 0-13Q-4-104 32-150Q10-94 8-13L7 99"/>
 ${Array.from({ length: 7 }, (_, i) => `<path transform="translate(${i * 2} ${29 - i * 20}) rotate(${i % 2 ? 24 : -20}) scale(${i % 2 ? 1 : -1} 1)" d="M0 0Q21-54 74-67Q51-23 0 0"/>`).join('')}</g>
 <ellipse cx="309" cy="417" rx="285" ry="54" fill="#cdb586" opacity=".35"/>
 <g stroke="#283e34" stroke-width="4" stroke-linejoin="round">
 <path fill="#e86d49" d="M95 337Q78 234 181 235Q276 224 286 338Z"/>
 <path fill="#f7b443" d="M333 324Q333 211 439 211T531 343Z"/>
 <g transform="translate(88 84) scale(2.05) rotate(6 50 63)">${face('bunny')}</g>
 <g transform="translate(342 100) scale(1.94) rotate(-9 50 63)">${face('cat')}</g>
 <path fill="#c18547" d="M40 276v30l127 135 411 28v-30L449 303Z"/>
 <path fill="url(#wood)" d="M40 276l410 28 128 135-411-28Z"/>
 <path d="M167 411v29"/>
 <g stroke="#9e703e" stroke-width="1.35" fill="none">${grid}</g>
 ${stones.map(([x, y], i) => `<g transform="translate(${89 + x * 42 + y * 11.75} ${292 + x * 3 + y * 12.25})"><ellipse cy="4" rx="14" ry="8" fill="#ab713e" stroke="none"/><ellipse rx="14" ry="8" stroke-width="1.5" fill="${i % 2 ? '#fff8e6' : '#273d37'}"/><path d="M-7-2q4-4 9-2" fill="none" stroke="white" stroke-width="2" opacity=".6"/></g>`).join('')}
 <ellipse cx="141" cy="286" rx="26" ry="17" fill="#fff9e6"/><ellipse cx="253" cy="282" rx="24" ry="18" fill="#fff9e6"/>
 <ellipse cx="383" cy="294" rx="24" ry="16" fill="#344842"/><ellipse cx="493" cy="318" rx="23" ry="17" fill="#344842"/>
 <path fill="#fef6dc" d="M3 356h83q0 58-40 58T3 356Z"/><ellipse fill="#a3b96c" cx="44.5" cy="356" rx="41.5" ry="12"/>
 <path stroke="#b9aa81" fill="none" stroke-linecap="round" d="M31 327q-10-8 0-17t0-17M51 332q-10-8 0-17"/>
 </g></svg>`
}
