import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// PLACEHOLDER SPA entry (TASK-0001). The walking skeleton (TASK-0002) replaces this.
function App() {
  return (
    <main>
      <h1>SkillQuest</h1>
      <p>Placeholder build {__APP_VERSION__}</p>
    </main>
  );
}

const root = document.getElementById('root');
if (!root) throw new Error('#root element missing from index.html');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
