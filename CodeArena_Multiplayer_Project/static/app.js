const socket=io();let room=null,me=null,selected="tictactoe",isHost=false,lastState=null;
const $=id=>document.getElementById(id);
const gameList=[["tictactoe","⭕","Tic Tac Toe"],["rps","✊","Rock Paper Scissors"],["number","🔢","Number Hunt"],["math","🧮","Math Sprint"],["scramble","🔤","Word Scramble"],["reaction","⚡","Reaction Race"],["dice","🎲","Dice Duel"],["higher","📈","Higher / Lower"],["emoji","🚀","Emoji Decode"],["quiz","🧠","Quiz Battle"],["connect4","🔴","Connect Four"],["typing","⌨️","Typing Race"]];
function show(id){["home","lobby","play"].forEach(x=>$(x).classList.toggle("hidden",x!==id))}
function toast(t){$("toast").textContent=t;$("toast").style.display="block";setTimeout(()=>$("toast").style.display="none",2300)}
function name(){return $("name").value.trim()||"Player"}
$("create").onclick=()=>socket.emit("create_room",{name:name()});
$("join").onclick=()=>socket.emit("join_room",{name:name(),code:$("roomInput").value});
socket.on("room_created",d=>{room=d.code;me=d.player_id;show("lobby")});
socket.on("joined_room",d=>{room=d.code;me=d.player_id;show("lobby")});
socket.on("error_message",m=>{$("homeError").textContent=m;$("lobbyError").textContent=m;toast(m)});
$("copy").onclick=()=>navigator.clipboard.writeText(room).then(()=>toast("Room code copied: "+room));
$("games").innerHTML=gameList.map(([id,ic,n])=>`<div class="gamecard ${id===selected?"selected":""}" data-game="${id}"><div class="gameicon">${ic}</div><div class="gamename">${n}</div></div>`).join("");
$("games").onclick=e=>{let c=e.target.closest("[data-game]");if(!c)return;selected=c.dataset.game;document.querySelectorAll(".gamecard").forEach(x=>x.classList.toggle("selected",x.dataset.game===selected))};
$("start").onclick=()=>socket.emit("start_game",{code:room,game:selected});
socket.on("room_update",r=>{room=r.code;isHost=r.host===me;$("roomCode").textContent=r.code;$("playCode").textContent=r.code;$("players").innerHTML=r.players.map(p=>`<span class="player">${p.name}${p.id===r.host?" 👑":""}</span>`).join("");if(r.status==="playing"){show("play");lastState=r;render(r)}else show("lobby")});
$("backLobby").onclick=()=>show("lobby");
$("restart").onclick=()=>socket.emit("restart_game",{code:room});
function act(action){socket.emit("game_action",{code:room,action})}
function button(label,fn,cls="primary"){return `<button class="${cls}" data-action="${label}">${label}</button>`}
function render(r){let s=r.state,g=r.game;let names=Object.fromEntries(r.players.map(p=>[p.id,p.name]));$("gameTitle").textContent=gameList.find(x=>x[0]===g)?.[2]||g;$("scoreboard").innerHTML=r.players.map(p=>`<span class="score">${p.name} · ⭐ ${p.score}</span>`).join("");let out="";
const winner=s.winner; const winText=winner==="draw"?"It's a draw!":winner?`${names[winner]||"Player"} wins!`:"";
if(g==="tictactoe"){let mark=s.board;out=`<p>${winText|| (s.turn===me?"Your turn":"Waiting for opponent…")}</p><div class="board">${mark.map((v,i)=>`<button class="cell" data-cell="${i}">${v}</button>`).join("")}</div>`}
if(g==="rps"){out=`<h2>Choose your move</h2><div class="choices">${["rock","paper","scissors"].map((v,i)=>`<button class="choice" data-choice="${v}">${["✊","✋","✌️"][i]}</button>`).join("")}</div><p>${s.result?JSON.stringify(s.result.moves)+" · "+winText:Object.keys(s.moves).length+" / "+r.players.length+" moves submitted"}</p>`}
if(g==="number"){out=`<h2>Guess the secret number (1–30)</h2><input id="guess" type="number" min="1" max="30" placeholder="Your guess"><button id="guessBtn" class="primary">Guess</button><p>${winText||Object.entries(s.guesses).map(([id,x])=>(names[id]||"Player")+": "+x.value+" ("+x.hint+")").join(" · ")}</p>`}
if(g==="math"){out=`<h2>${s.question}</h2><input id="answer" type="number" placeholder="Answer"><button id="answerBtn" class="primary">Submit answer</button><p>${winText||"Be the first to solve it!"}</p>`}
if(g==="scramble"){out=`<p>Unscramble this word</p><div class="big">${s.scrambled}</div><input id="answer" placeholder="Your answer"><button id="answerBtn" class="primary">Submit</button><p>${winText}</p>`}
if(g==="reaction"){out=`<h2>Reaction Race</h2><p>${s.started?"Wait for green, then tap!":"Press ready to start the random countdown."}</p><button id="ready" class="primary">${s.started?"READY…":"I'm ready"}</button><button id="tap" class="primary">TAP NOW!</button><p>${Object.entries(s.times||{}).map(([id,t])=>(names[id]||"Player")+": "+t+" ms").join(" · ")} ${winText}</p>`}
if(g==="dice"){out=`<h2>Roll the dice</h2><button id="roll" class="primary">🎲 Roll</button><p>${Object.entries(s.rolls).map(([id,v])=>(names[id]||"Player")+": "+v).join(" · ")}</p><p>${winText}</p>`}
if(g==="higher"){out=`<h2>Guess the number (1–100)</h2><input id="guess" type="number" placeholder="Your guess"><button id="guessBtn" class="primary">Guess</button><p>${Object.entries(s.guesses).map(([id,x])=>(names[id]||"Player")+": "+x.hint).join(" · ")} ${winText}</p>`}
if(g==="emoji"){out=`<div class="big">${s.emoji}</div><p>Guess the phrase from emojis</p><input id="answer" placeholder="Your answer"><button id="answerBtn" class="primary">Submit</button><p>${winText}</p>`}
if(g==="quiz"){let q=s.question;out=`<h2>${q.q}</h2><div>${q.a.map((a,i)=>`<button class="secondary quizopt" data-quiz="${i}">${a}</button>`).join("")}</div><p>Question ${s.index+1} / 5 · ${winText}</p>`}
if(g==="connect4"){out=`<p>${winText|| (s.turn===me?"Your turn":"Opponent's turn")}</p><div class="connect">${s.board.flatMap((row,ri)=>row.map((v,ci)=>`<button class="dot ${v}" data-col="${ci}" title="Column ${ci+1}"></button>`)).join("")}</div>`}
if(g==="typing"){out=`<h2>Type this sentence as fast as you can</h2><p>${s.phrase}</p><input id="typeText" placeholder="Start typing here"><button id="finishType" class="primary">Submit finished text</button><p>${Object.keys(s.finished).length} / ${r.players.length} finished · ${winText}</p>`}
if(winner && winner!=="draw")out+=`<div class="big">🏆 ${winText}</div>`;else if(winner==="draw")out+=`<div class="big">🤝 Draw!</div>`;
$("gameArea").innerHTML=out;
$("gameArea").querySelectorAll("[data-cell]").forEach(b=>b.onclick=()=>act({type:"move",index:+b.dataset.cell}));
$("gameArea").querySelectorAll("[data-choice]").forEach(b=>b.onclick=()=>act({type:"move",choice:b.dataset.choice}));
$("gameArea").querySelectorAll("[data-col]").forEach(b=>b.onclick=()=>act({type:"drop",col:+b.dataset.col}));
$("gameArea").querySelectorAll("[data-quiz]").forEach(b=>b.onclick=()=>act({type:"answer",value:+b.dataset.quiz}));
if($("guessBtn"))$("guessBtn").onclick=()=>act({type:"guess",value:$("guess").value});
if($("answerBtn"))$("answerBtn").onclick=()=>act({type:"answer",value:$("answer").value});
if($("ready"))$("ready").onclick=()=>act({type:"ready"});
if($("tap"))$("tap").onclick=()=>act({type:"tap"});
if($("roll"))$("roll").onclick=()=>act({type:"roll"});
if($("finishType"))$("finishType").onclick=()=>act({type:"finish",text:$("typeText").value});
}
$("sendChat").onclick=sendChat;$("chatInput").addEventListener("keydown",e=>{if(e.key==="Enter")sendChat()});
function sendChat(){let v=$("chatInput").value.trim();if(v){socket.emit("chat",{code:room,message:v});$("chatInput").value=""}}
socket.on("chat_message",m=>{let d=document.createElement("div");d.textContent=m.name+": "+m.message;$("messages").appendChild(d);$("messages").scrollTop=$("messages").scrollHeight});
