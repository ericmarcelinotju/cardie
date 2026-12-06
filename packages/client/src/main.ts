import { Client } from '@colyseus/sdk';
import { CardImages } from './shared/card-images';
import { replaceChildren } from './shared/dom';
import { serverUrl, TableNetwork, type TableConnection } from './shared/network';
import { lobbyScreen } from './features/lobby/lobby-screen';
import { SessionScreen } from './features/session/session-screen';

const root = document.getElementById('app') as HTMLElement;
const network = new TableNetwork(new Client(serverUrl()));

function showLobby(): void {
  replaceChildren(root, lobbyScreen(network, showTable));
}

function showTable(connection: TableConnection): void {
  replaceChildren(root, new SessionScreen(connection, new CardImages(), showLobby).element);
}

showLobby();
