# BookMyEvent

BookMyEvent is a full-stack event ticket booking app built for a test-driven development kata. Attendees can discover events, compare prices for a group, book tickets, and manage their bookings. Admins can create and edit listings, add seats, and remove events from the catalog.

The frontend is a React and TypeScript single-page app built with Vite, Tailwind CSS, HTML, and CSS. The REST API uses Node.js, TypeScript, and Express with JWT authentication. A file-backed SQLite database stores users, events, and bookings.

## What you can do

- **Find an event.** Browse upcoming events or filter by name, venue, category, dates, and per-ticket price.
- **Plan for a group.** Search for a ticket quantity and total budget. Results show the group price and account for available seats and the tickets you already hold.
- **Book with a clear total.** Each account can hold up to 10 tickets per event across bookings. If the price changes while the booking dialog is open, the app shows both totals and asks you to confirm the new one.
- **Manage your tickets.** Before the event starts, you can cancel your booking or release part of it. Released seats return to the event, and tickets you keep retain their original price.
- **Manage the catalog.** Admins can create, edit, and delete events and add seats. Event codes must be unique. Admins choose from Concert, Conference, Sports, Theatre, Festival, and Other.

## Run locally

Choose the **seeded demo** to try the full app right away. For code changes, follow **Development setup** to run the API and frontend in separate terminals.

### Install once

Install Node.js 22.13 or newer, then run these commands in a terminal. If you already have the repository, open a terminal in the `BookMyEvent` folder and run `npm ci`.

```sh
git clone https://github.com/Archer7788/BookMyEvent.git
cd BookMyEvent
npm ci
```

On Windows PowerShell, replace `npm` with `npm.cmd` if PowerShell blocks `npm.ps1`.

### Seeded demo

1. From the project folder, run `npm run demo` and leave that terminal open.
2. Open [http://127.0.0.1:3001](http://127.0.0.1:3001).
3. Sign in as the demo admin with **`admin@gmail.com`** and **`admin123`**, or register a new attendee account.

This command builds the frontend and serves it together with the backend. The demo comes with 10 events and two bookings, and the data resets when the demo restarts. Try **Group budget** with 4 tickets and ₹2,000, or open **My bookings** as the demo admin to preview a partial ticket release.

### Development setup

1. **Create `.env`.** In the project folder, run the command for your shell.

   | Shell | Command |
   | --- | --- |
   | Windows PowerShell | `Copy-Item .env.example .env` |
   | macOS or Linux | `cp .env.example .env` |

   Then generate a JWT signing secret and paste the result after `JWT_SECRET=` in `.env`.

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

2. **Start the backend in Terminal 1.** From the project folder, run `npm start` and leave it running. The API listens on port `3000` and creates `data/book-my-event.sqlite` to store data between runs.
3. **Start the frontend in Terminal 2.** Open a new terminal in the same folder and run `npm run dev`. Open [http://127.0.0.1:5173](http://127.0.0.1:5173) and register an account. Vite forwards API requests to the backend.

To create events in the development database, grant your registered account admin access. Replace `you@example.com` with the email you registered, then sign out and back in to see the **Admin** tab.

```sh
npm run admin:grant -- you@example.com
```

To preview the production build locally, stop the development servers with `Ctrl+C`, run `npm run build` followed by `npm start`, and open [http://127.0.0.1:3000](http://127.0.0.1:3000).

## Testing

```sh
npm test
npm run typecheck
npm run test:coverage
```

The tests cover authentication and admin permissions, event search, duplicate event codes, booking limits, concurrent seat reservations, price changes, and ticket release. The backend coverage command reports coverage for `server/src`.

## Screenshots

### Explore

![Explore page showing the featured Jaipur Indie Music Night and upcoming events](docs/screenshots/explore.jpg)

### Group budget search

![Search results showing the total for four tickets at each event](docs/screenshots/group-budget.jpg)

### Booking review

![Booking dialog estimating ₹1,199.80 for four jazz tickets](docs/screenshots/booking.jpg)

### My bookings

![Confirmed bookings with options to release tickets or cancel](docs/screenshots/my-bookings.jpg)

### Partial ticket release

![Release dialog showing the three tickets the buyer will keep](docs/screenshots/release-tickets.jpg)

### Admin

![Admin event catalog with controls to add and edit events, add seats, and delete events](docs/screenshots/admin.jpg)

## My AI Usage

I used ChatGPT through OpenAI Codex to brainstorm the group budget search and partial ticket release features, learn how relevant code worked, and get help when I ran into errors.

- **UI design and frontend.** I used Codex to explore layouts and refine typography, color, spacing, and responsive behavior. It helped build the sign-in and registration screens, connect the upcoming-events view, create the welcome artwork, and redesign the event cards, carousel, and booking dialogs.
- **Backend development.** I used it to help implement the file-backed SQLite connection and verify that records persisted after reopening the database. It also helped implement and test the local admin setup command and document booking and inventory rules in the code.
- **Testing and debugging.** I used it to help write failing tests for login and admin event creation using shared test fixtures, and to fix numeric price filters and add regression tests.
- **Project review.** I asked it to scan the project for errors and check it against the kata requirements, including the ticket limit, sold-out events, and cancellation rules.

### Reflection

AI saved me time on repetitive checks and helped me investigate errors and try UI ideas quickly. I reviewed the changes against the kata, checked the test results, and tried the booking and admin flows in the browser.
