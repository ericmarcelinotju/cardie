import { Client } from '@colyseus/sdk';
import type { GameId } from '@tabletop/engine';
import { CardImages } from './shared/card-images';
import { replaceChildren } from './shared/dom';
import { serverUrl, TableNetwork, type TableConnection } from './shared/network';
import { lobbyScreen } from './features/lobby/lobby-screen';
import { newTableScreen } from './features/new-table/new-table-screen';
import { SessionScreen } from './features/session/session-screen';

const root = document.getElementById('app') as HTMLElement;
const network = new TableNetwork(new Client(serverUrl()));
let nickname = '';

function showLobby(): void {
  replaceChildren(root, lobbyScreen({ network, nickname, onNewTable: showNewTable, onConnected: showTable }));
}

function showNewTable(chosenNickname: string, game: GameId): void {
  nickname = chosenNickname;
  replaceChildren(root, newTableScreen({ network, nickname, game, onConnected: showTable, onBack: showLobby }));
}

function showTable(connection: TableConnection): void {
  replaceChildren(root, new SessionScreen(connection, new CardImages(), showLobby).element);
}

showLobby();
