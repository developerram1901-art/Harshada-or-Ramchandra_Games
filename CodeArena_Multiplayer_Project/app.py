import os, random, string, time, copy
from flask import Flask, render_template, request
from flask_socketio import SocketIO, join_room, emit

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "change-this-secret")
socketio = SocketIO(
    app,
    cors_allowed_origins="*",
    async_mode="threading",
    ping_interval=20,
    ping_timeout=60
)

rooms = {}

GAMES = {
 "tictactoe":"Tic Tac Toe", "rps":"Rock Paper Scissors", "number":"Number Hunt",
 "math":"Math Sprint", "scramble":"Word Scramble", "reaction":"Reaction Race",
 "dice":"Dice Duel", "higher":"Higher or Lower", "emoji":"Emoji Decode",
 "quiz":"Quiz Battle", "connect4":"Connect Four", "typing":"Typing Race"
}
WORDS = ["PYTHON","JAVASCRIPT","GALAXY","ROBOT","PLANET","PUZZLE","NETWORK","BROWSER"]
QUIZ = [
 {"q":"HTML ka full form kya hai?","a":["HyperText Markup Language","HighText Machine Language","Hyper Tool Multi Language"],"correct":0},
 {"q":"CSS kis kaam aata hai?","a":["Database","Styling","Server hosting"],"correct":1},
 {"q":"Python mein list kaise likhte hain?","a":["{}","()","[]"],"correct":2},
 {"q":"JavaScript browser mein kya kar sakta hai?","a":["Page interactive banana","Computer ko format karna","Internet band karna"],"correct":0},
 {"q":"HTTP ka use kis liye hota hai?","a":["Web communication","Image editing","Sound recording"],"correct":0}
]

def room_code():
    while True:
        code=''.join(random.choices(string.ascii_uppercase+string.digits,k=5))
        if code not in rooms: return code

def public_room(code):
    r=rooms.get(code)
    if not r: return None
    safe_state=copy.deepcopy(r.get("state",{}))
    # Keep answers on the server; never send them to players before the round ends.
    if r.get("game")=="number": safe_state.pop("target",None)
    if r.get("game")=="higher": safe_state.pop("number",None)
    if r.get("game")=="math": safe_state.pop("answer",None)
    if r.get("game")=="scramble": safe_state.pop("word",None)
    if r.get("game")=="emoji": safe_state.pop("answer",None)
    if r.get("game")=="quiz" and safe_state.get("question"): safe_state["question"].pop("correct",None)
    return {"code":code,"players":[{"id":p["id"],"name":p["name"],"score":p.get("score",0)} for p in r["players"].values()],
            "host":r["host"],"game":r.get("game"),"status":r["status"],"state":safe_state}

def push_room(code):
    if code in rooms: socketio.emit("room_update", public_room(code), to=code)

def new_state(game, players):
    ids=list(players.keys())
    if game=="tictactoe": return {"board":[""]*9,"turn":ids[0],"winner":None}
    if game=="rps": return {"moves":{},"round":1,"result":None}
    if game=="number": return {"target":random.randint(1,30),"guesses":{},"winner":None}
    if game=="math": return {"question":None,"answer":None,"winner":None,"round":1}
    if game=="scramble":
        w=random.choice(WORDS); return {"word":w,"scrambled":"".join(random.sample(list(w),len(w))),"winner":None}
    if game=="reaction": return {"started":False,"start_at":None,"times":{},"winner":None}
    if game=="dice": return {"rolls":{},"round":1,"winner":None}
    if game=="higher": return {"number":random.randint(1,100),"guesses":{},"winner":None}
    if game=="emoji": return {"emoji":"🚀🌙⭐","answer":"SPACE","winner":None}
    if game=="quiz": return {"index":0,"answers":{},"scores":{},"question":QUIZ[0],"winner":None}
    if game=="connect4": return {"board":[[""]*7 for _ in range(6)],"turn":ids[0],"winner":None}
    if game=="typing": return {"phrase":"The quick brown fox jumps over the lazy dog","finished":{},"winner":None}
    return {}

@app.route("/")
def index(): return render_template("index.html")

@socketio.on("create_room")
def create_room(data):
    name=(data.get("name") or "Player").strip()[:18]
    code=room_code(); sid=request.sid
    rooms[code]={"host":sid,"players":{sid:{"id":sid,"name":name,"score":0}},"status":"lobby","game":None,"state":{}}
    join_room(code); emit("room_created",{"code":code,"player_id":sid})
    push_room(code)

@socketio.on("join_room")
def join_game(data):
    code=(data.get("code") or "").strip().upper()
    name=(data.get("name") or "Player").strip()[:18]
    if code not in rooms: return emit("error_message","Room code nahi mila. Code check karo.")
    r=rooms[code]
    if r["status"]=="playing": return emit("error_message","Game already start ho chuka hai.")
    if len(r["players"])>=12: return emit("error_message","Room full hai (maximum 12 players).")
    sid=request.sid
    r["players"][sid]={"id":sid,"name":name,"score":0}
    join_room(code); emit("joined_room",{"code":code,"player_id":sid})
    push_room(code)

@socketio.on("start_game")
def start_game(data):
    code=data.get("code","").upper(); game=data.get("game")
    r=rooms.get(code)
    if not r: return emit("error_message","Room nahi mila.")
    if request.sid!=r["host"]: return emit("error_message","Sirf host game start kar sakta hai.")
    if game not in GAMES: return emit("error_message","Invalid game.")
    if len(r["players"])<2: return emit("error_message","Khelne ke liye kam se kam 2 players chahiye.")
    r["game"]=game; r["status"]="playing"; r["state"]=new_state(game,r["players"])
    if game=="math":
        n1,n2=random.randint(2,15),random.randint(2,15)
        r["state"].update({"question":f"{n1} + {n2} = ?","answer":n1+n2})
    push_room(code)

@socketio.on("game_action")
def game_action(data):
    code=data.get("code","").upper(); action=data.get("action",{})
    r=rooms.get(code)
    if not r or r["status"]!="playing": return
    sid=request.sid
    if sid not in r["players"]: return
    s=r["state"]; g=r["game"]; kind=action.get("type")
    def win(pid):
        if pid in r["players"]:
            s["winner"]=pid; r["players"][pid]["score"]+=1
    if g=="tictactoe" and kind=="move":
        i=action.get("index",-1)
        if s.get("winner") or s["turn"]!=sid or not isinstance(i,int) or not 0<=i<9 or s["board"][i]: return
        mark="X" if list(r["players"]).index(sid)%2==0 else "O"
        s["board"][i]=mark
        b=s["board"]; lines=[(0,1,2),(3,4,5),(6,7,8),(0,3,6),(1,4,7),(2,5,8),(0,4,8),(2,4,6)]
        if any(b[a] and b[a]==b[c]==b[d] for a,c,d in lines): win(sid)
        elif all(b): s["winner"]="draw"
        else: s["turn"]=next((p for p in r["players"] if p!=sid),sid)
    elif g=="rps" and kind=="move":
        choice=action.get("choice")
        if choice not in ["rock","paper","scissors"]: return
        s["moves"][sid]=choice
        if len(s["moves"])>=2:
            ids=list(s["moves"]); a,b=ids[:2]; x,y=s["moves"][a],s["moves"][b]
            result="draw" if x==y else (a if (x,y) in [("rock","scissors"),("paper","rock"),("scissors","paper")] else b)
            s["result"]={"winner":result,"moves":{r["players"][p]["name"]:s["moves"][p] for p in ids}}
            if result!="draw": win(result)
    elif g=="number" and kind=="guess":
        try: guess=int(action.get("value"))
        except: return
        if not 1<=guess<=30: return
        if guess==s["target"]: win(sid)
        else: s["guesses"][sid]={"value":guess,"hint":"Higher" if guess<s["target"] else "Lower"}
    elif g=="math" and kind=="answer":
        try: val=int(action.get("value"))
        except: return
        if val==s["answer"]: win(sid)
    elif g=="scramble" and kind=="answer":
        if str(action.get("value","")).strip().upper()==s["word"]: win(sid)
    elif g=="reaction" and kind=="ready":
        if not s["started"]:
            s["started"]=True; s["start_at"]=time.time()+random.uniform(2,5)
    elif g=="reaction" and kind=="tap":
        if s.get("start_at") and time.time()>=s["start_at"] and sid not in s["times"]:
            s["times"][sid]=round((time.time()-s["start_at"])*1000,1)
            if len(s["times"])>=len(r["players"]):
                winner=min(s["times"],key=s["times"].get); win(winner)
    elif g=="dice" and kind=="roll":
        if sid not in s["rolls"]:
            s["rolls"][sid]=random.randint(1,6)
            if len(s["rolls"])>=len(r["players"]):
                high=max(s["rolls"].values()); winners=[p for p,v in s["rolls"].items() if v==high]
                if len(winners)==1: win(winners[0])
                else: s["winner"]="draw"
    elif g=="higher" and kind=="guess":
        try: val=int(action.get("value"))
        except: return
        if val==s["number"]: win(sid)
        else: s["guesses"][sid]={"value":val,"hint":"Too low" if val<s["number"] else "Too high"}
    elif g=="emoji" and kind=="answer":
        if str(action.get("value","")).strip().upper()==s["answer"]: win(sid)
    elif g=="quiz" and kind=="answer":
        q=s["question"]; idx=action.get("value")
        if sid in s["answers"] or not isinstance(idx,int): return
        s["answers"][sid]=idx
        if idx==q["correct"]: s["scores"][sid]=s["scores"].get(sid,0)+1
        if len(s["answers"])>=len(r["players"]):
            if s["index"]+1<len(QUIZ):
                s["index"]+=1; s["question"]=QUIZ[s["index"]]; s["answers"]={}
            else:
                winner=max(s["scores"],key=s["scores"].get) if s["scores"] else None
                if winner: win(winner)
                else: s["winner"]="draw"
    elif g=="connect4" and kind=="drop":
        col=action.get("col")
        if s.get("winner") or s["turn"]!=sid or not isinstance(col,int) or not 0<=col<7: return
        board=s["board"]; mark="R" if list(r["players"]).index(sid)%2==0 else "Y"
        row=next((rr for rr in range(5,-1,-1) if not board[rr][col]),None)
        if row is None: return
        board[row][col]=mark
        dirs=[(1,0),(0,1),(1,1),(1,-1)]
        for dr,dc in dirs:
            count=1
            for sign in [-1,1]:
                rr,cc=row+dr*sign,col+dc*sign
                while 0<=rr<6 and 0<=cc<7 and board[rr][cc]==mark:
                    count+=1; rr+=dr*sign; cc+=dc*sign
            if count>=4: win(sid); break
        if not s.get("winner"): s["turn"]=next((p for p in r["players"] if p!=sid),sid)
    elif g=="typing" and kind=="finish":
        phrase=s["phrase"]
        if action.get("text")==phrase:
            s["finished"][sid]=round(time.time(),2)
            if len(s["finished"])>=len(r["players"]):
                winner=min(s["finished"],key=s["finished"].get); win(winner)
    push_room(code)

@socketio.on("restart_game")
def restart_game(data):
    code=data.get("code","").upper(); r=rooms.get(code)
    if not r or request.sid!=r["host"]: return
    for p in r["players"].values(): p["score"]=p.get("score",0)
    r["state"]=new_state(r["game"],r["players"])
    if r["game"]=="math":
        a,b=random.randint(2,15),random.randint(2,15); r["state"].update({"question":f"{a} + {b} = ?","answer":a+b})
    push_room(code)

@socketio.on("chat")
def chat(data):
    code=data.get("code","").upper(); r=rooms.get(code)
    if not r or request.sid not in r["players"]: return
    msg=str(data.get("message",""))[:200].strip()
    if msg: socketio.emit("chat_message",{"name":r["players"][request.sid]["name"],"message":msg},to=code)

@socketio.on("disconnect")
def disconnect():
    sid=request.sid
    for code,r in list(rooms.items()):
        if sid in r["players"]:
            del r["players"][sid]
            if not r["players"]: del rooms[code]
            else:
                if r["host"]==sid: r["host"]=next(iter(r["players"]))
                if r["status"]=="playing" and r.get("state",{}).get("turn")==sid:
                    r["state"]["turn"]=next(iter(r["players"]))
                push_room(code)
            break

if __name__=="__main__":
    port=int(os.environ.get("PORT",5000))
    socketio.run(app,host="0.0.0.0",port=port,allow_unsafe_werkzeug=True)
