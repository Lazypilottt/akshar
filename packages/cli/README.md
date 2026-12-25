# akshar-cli

Akshar finds layout and script bugs in web apps that speak Indian languages. It opens every screen of an
app in up to 12 languages, checks what the browser really drew, and shows the problems in a static web
report.

You need Node.js 22.18 or newer. It was only tested on Linux.

```bash
npm install --save-dev akshar-cli
```

```bash
npx playwright install chromium
```

Write a file named `akshar.config.ts`:

```ts
import { defineConfig } from 'akshar-cli';

export default defineConfig({
  name: 'My shop',
  baseURL: 'http://localhost:3000',
  server: { command: 'npm start' },
  routes: ['/', '/cart'],
  languages: ['hi', 'ta', 'bn'],
  // How the app is told which language to show: here /?lang=hi
  switchLanguage: { by: 'query', name: 'lang' },
});
```

```bash
npx akshar run
```

It writes the report to `.akshar/report`. Any file server can show that folder, for example
`npx http-server .akshar/report`. Add `.akshar` to your `.gitignore`.

The [README of the project](https://github.com/Lazypilottt/akshar#readme) explains the settings, the check
for pull requests, how accurate it is, and what it cannot do.

Apache-2.0
