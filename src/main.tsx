import '@fontsource-variable/geist';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { takeShared } from './library/shareTarget';
import { takeSongSelectHash } from './songselect/hashImport';
import { songSelectPayloadFromShared } from './songselect/shareImport';

const sharedRaw = takeShared();
const sharedPayload = songSelectPayloadFromShared(sharedRaw);
const hash = takeSongSelectHash();
const shared = sharedPayload ? null : sharedRaw;
const songSelectHash = sharedPayload ?? hash;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App shared={shared} songSelectHash={songSelectHash} />
  </StrictMode>,
);
