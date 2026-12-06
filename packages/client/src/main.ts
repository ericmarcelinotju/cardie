import { Client } from '@colyseus/sdk';
import { replaceChildren } from './shared/dom';
import { serverUrl, TableNetwork, type TableConnection } from './shared/network';
import { lobbyScreen } from './features/lobby/lobby-screen';
import { TableScreen } from './features/table/table-screen';

const root = document.getElementById('app') as HTMLElement;
const network = new TableNetwork(new Client(serverUrl()));

function showLobby(): void {
  replaceChildren(root, lobbyScreen(network, showTable));
}

function showTable(connection: TableConnection): void {
  replaceChildren(root, new TableScreen(connection, showLobby).element);
}

showLobby();
