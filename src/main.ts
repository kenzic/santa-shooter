import './ui/styles.css';
import { Game } from './core/Game';

const root = document.getElementById('app')!;
const game = new Game(root);
game.start();
