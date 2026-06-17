from flask import Flask, jsonify, render_template, request
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
import time

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 300 # 5 minutes

def parse_feed():
    try:
        r = requests.get(FEED_URL, timeout=10)
        r.raise_for_status()
    except Exception as e:
        print(f"Error fetching feed: {e}")
        return None

    try:
        namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
        root = ET.fromstring(r.content)
        
        feed_updated = root.find('atom:updated', namespaces)
        feed_updated_text = feed_updated.text if feed_updated is not None else ""

        entries = []
        for entry in root.findall('atom:entry', namespaces):
            title = entry.find('atom:title', namespaces).text # Date, e.g. "June 16, 2026"
            updated = entry.find('atom:updated', namespaces).text
            link_elem = entry.find('atom:link[@rel="alternate"]', namespaces)
            link = link_elem.get('href') if link_elem is not None else ""
            content_elem = entry.find('atom:content', namespaces)
            content_html = content_elem.text if content_elem is not None else ""
            
            soup = BeautifulSoup(content_html, 'html.parser')
            
            items = []
            current_type = None
            current_content = []
            
            for child in soup.children:
                if child.name == 'h3':
                    if current_type:
                        items.append({
                            'type': current_type,
                            'html': "".join(str(x) for x in current_content).strip()
                        })
                    current_type = child.get_text().strip()
                    current_content = []
                else:
                    if current_type:
                        current_content.append(child)
                    elif child.name is not None:
                        if str(child).strip():
                            current_type = 'Update'
                            current_content.append(child)
                    
            if current_type and current_content:
                items.append({
                    'type': current_type,
                    'html': "".join(str(x) for x in current_content).strip()
                })
                
            if not items and content_html.strip():
                items.append({
                    'type': 'Update',
                    'html': content_html.strip()
                })
                
            entries.append({
                'date': title,
                'updated': updated,
                'link': link,
                'items': items
            })
            
        return {
            "feed_updated": feed_updated_text,
            "entries": entries
        }
    except Exception as e:
        print(f"Error parsing feed: {e}")
        return None

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    if force_refresh or not cache["data"] or (current_time - cache["last_fetched"] > CACHE_DURATION):
        data = parse_feed()
        if data:
            cache["data"] = data
            cache["last_fetched"] = current_time
        elif not cache["data"]:
            return jsonify({"status": "error", "message": "Failed to fetch and parse release notes"}), 500
            
    return jsonify({
        "status": "success",
        "cached": not force_refresh and (current_time - cache["last_fetched"] <= CACHE_DURATION),
        "last_fetched": cache["last_fetched"],
        "data": cache["data"]
    })

if __name__ == '__main__':
    app.run(debug=True, port=5001)
