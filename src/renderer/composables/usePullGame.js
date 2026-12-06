import { inject, provide } from 'vue';

const PULL_GAME = Symbol('pull game');

export const providePullGame = (game) => provide(PULL_GAME, game);

export const usePullGame = () => inject(PULL_GAME);
