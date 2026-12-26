# CodeArena Multiplayer

12 live mini-games for friends on phones and laptops. Built with Python Flask + Flask-SocketIO, HTML, CSS and JavaScript.

## Run locally (Windows)
1. Install Python 3.10 or newer.
2. Open Command Prompt in this folder.
3. Run:
   ```bat
   py -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   python app.py
   ```
4. Open http://127.0.0.1:5000

For another device on the same Wi-Fi, open `http://YOUR-PC-LAN-IP:5000` (allow Python through Windows Firewall).

## Deploy to Render
1. Upload this entire folder to a GitHub repository.
2. In Render choose **New + → Blueprint**, connect the repository.
3. Render reads `render.yaml` and deploys the web service.
4. Open the generated `https://....onrender.com` URL and share it with friends.
5. Create a room and share its 5-character code.

## Included games
Tic Tac Toe, Rock Paper Scissors, Number Hunt, Math Sprint, Word Scramble, Reaction Race, Dice Duel, Higher or Lower, Emoji Decode, Quiz Battle, Connect Four, Typing Race.

## Notes
- The server keeps rooms in memory. Restarting/redeploying the service clears active rooms.
- This starter project is designed for small private rooms (up to 12 players). For larger scale, add Redis-backed Socket.IO, persistent accounts, moderation and rate limits.
- Free Render services may sleep when inactive; the first visit after sleeping can take a little time.
- Quiz and Emoji Decode currently use built-in sample content. Extend `QUIZ` and game logic in `app.py` to add more content.
