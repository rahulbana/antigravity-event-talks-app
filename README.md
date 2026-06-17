# BigQuery Release Explorer

A premium, interactive web application built with **Python Flask** and **plain vanilla HTML, CSS, and JavaScript** that fetches, parses, filters, and shares Google BigQuery release notes.

## 🚀 Key Features

- **Live RSS Feed Parsing**: Fetches the official Google Cloud BigQuery Atom feed (`https://docs.cloud.google.com/feeds/bigquery-release-notes.xml`) in real-time, parsing and splitting daily updates into individual, category-labeled cards.
- **Premium Aesthetics**: High-end dark theme design featuring glassmorphism elements, radial gradient glows, hover micro-animations, and smooth scrolling.
- **Dashboard Stats**: Real-time counter metrics showcasing total updates, new features, announcements, and issues/deprecation counts.
- **Robust Searching & Filtering**: Search release notes by keyword search (updated in real-time) or filter by category type (Features, Announcements, Issues, Deprecations) via layout filter pills.
- **Simulated X (Twitter) Composer Dialog**: 
  - Uses modern CSS `@starting-style` and `transition-behavior: allow-discrete` to animate the `<dialog>` modal into and out of the top layer.
  - Features a real-time post preview card resembling a real post on X.
  - Implements Twitter-compliant character counting (where any URL counts as exactly 23 characters) and handles auto-truncating of the default compose draft so it fits within 280 characters on load.
  - Opens the official X Web Intent screen with the pre-filled post when shared.

## 🛠️ Tech Stack

- **Backend**: Python 3.9+, Flask, Requests, Beautiful Soup 4, XML ElementTree.
- **Frontend**: Vanilla HTML5, CSS3, Modern ES6 JavaScript.
- **Typography & Icons**: Google Material Symbols Outlined, Google Fonts (Inter & Outfit).

## 🏃 How to Run the Application

Follow these quick steps to launch the app on your local system:

1. **Activate the Virtual Environment**:
   ```bash
   source .venv/bin/activate
   ```

2. **Run the Flask Server**:
   ```bash
   python app.py
   ```
   *The server is configured to run locally on port `5001`.*

3. **Open in Browser**:
   Navigate to [http://127.0.0.1:5001](http://127.0.0.1:5001) in your browser.

## 📁 Project Structure

- `app.py`: Core Python Flask server containing XML fetching, parsing, client api endpoint, and HTML templating routes.
- `templates/`
  - `index.html`: Main HTML5 single-page application structure.
- `static/`
  - `css/style.css`: Premium dark layout stylings, custom shimmer animations, transitions, and typography.
  - `js/app.js`: Main frontend logic handling REST API requests, client-side searching, timeline generation, dialog modals, and X share integrations.
