import '@fontsource/overlock/latin-400.css';
import '@fontsource/overlock/latin-700.css';
import '@fontsource/overlock/latin-900.css';
import '@fontsource/sansita-swashed/latin-700.css';
import '@fontsource/sansita-swashed/latin-800.css';
import './ui/style.css';
import { Audio } from './audio/audio';
import { Input } from './core/input';
import { Autopilot } from './game/autopilot';
import { Game } from './game/game';
import { Stage } from './render/stage';
import { SaveStore } from './save/save';
import { Hud } from './ui/hud';
import { Screens } from './ui/screens';

function fatal(title: string, text: string) {
  const d = document.createElement('div'); d.className = 'fatal'; d.setAttribute('role', 'alert');
  const h = document.createElement('h1'), p = document.createElement('p'); h.textContent = title; p.textContent = text; d.append(h, p); document.body.append(d);
}

async function boot() {
  const canvas = document.querySelector<HTMLCanvasElement>('#view')!, ui = document.querySelector<HTMLElement>('#ui')!;
  if (!document.createElement('canvas').getContext('webgl2')) {
    fatal('Ce navigateur ne peut pas afficher Faufil', 'Le jeu a besoin de WebGL 2. Activez l’accélération matérielle dans les réglages du navigateur, ou essayez une version récente de Chrome, Edge, Firefox ou Safari.');
    return;
  }
  await Promise.all(['700 20px Overlock', '900 20px Overlock', '700 20px "Sansita Swashed"'].map(f => document.fonts.load(f))).catch(() => {});
  const save = new SaveStore(), stage = new Stage(canvas), input = new Input(canvas), hud = new Hud(), screens = new Screens(), audio = new Audio();
  ui.append(hud.root, screens.root);
  input.pick = (x, y) => stage.pick(x, y); input.onFirst = () => audio.start(); screens.onSound = n => audio.play(n);
  const game = new Game(stage, input, hud, screens, audio, save);
  addEventListener('resize', () => stage.pipe.resize());
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fatal('L’affichage a été interrompu', 'La carte graphique a coupé le rendu. Rechargez la page : votre partie est sauvegardée au début du tambour.'); });
  let last = performance.now();
  const frame = (now: number) => { const dt = Math.max(0, (now - last) / 1000); last = now; game.update(dt); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  document.querySelector('#boot')?.remove();
  // Accès réservé aux tests automatiques : ajouter ?test à l'adresse.
  if (new URLSearchParams(location.search).has('test')) Object.assign(window, { faufil: { game, stage, save, autopilot: () => { const b = new Autopilot(); b.reset(); game.bot = b; } } });
}

boot().catch(e => { console.error(e); fatal('Faufil n’a pas pu démarrer', 'Rechargez la page. Si le problème continue, mettez à jour votre navigateur et le pilote de votre carte graphique.'); });
