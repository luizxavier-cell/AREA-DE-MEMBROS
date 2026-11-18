import { createDecorator, type Preview } from 'storybook-solidjs-vite';

import '../src/app.css';

// Light/dark from the toolbar. The app's theme is the `dark` class on
// <html> (see src/lib/theme.ts), so the decorator only flips that class;
// it runs again whenever the global changes.
const withTheme = createDecorator((Story, context) => {
  document.documentElement.classList.toggle('dark', context.globals.theme === 'dark');
  return Story();
});

// No story ends with a focused field. On macOS, a password field in the story
// tests' Chromium turns Secure Input on for the whole system, which blocks
// global hotkeys (skhd), and the dev server keeps that browser open. blur()
// does not turn it off, nor does focusing a button: only another text field
// taking the focus does. So the focus passes through a throwaway field, held
// for two frames so the browser sees it, then falls back to <body>. This runs
// after every story, since a story that typed a password may have moved the
// focus on already. afterEach runs after `play`, so stories still assert focus.
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

const releaseFocus = async () => {
  const field = document.createElement('input');
  field.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
  document.body.append(field);
  field.focus();
  await nextFrame();
  await nextFrame();
  field.remove();
};

const preview: Preview = {
  tags: ['autodocs'],
  decorators: [withTheme],
  afterEach: releaseFocus,
  globalTypes: {
    theme: {
      description: 'Tema da interface',
      toolbar: {
        title: 'Tema',
        icon: 'mirror',
        items: [
          { value: 'light', title: 'Claro', icon: 'sun' },
          { value: 'dark', title: 'Escuro', icon: 'moon' },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: 'light',
  },
  parameters: {
    layout: 'centered',
    // The page background comes from the theme tokens, not this tool.
    backgrounds: { disable: true },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: {
      // Accessibility violations show in the A11y panel without failing.
      test: 'todo',
    },
  },
};

export default preview;
