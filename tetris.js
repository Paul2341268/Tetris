// --- 1. 설정 및 초기화 ---
const colors = [
    null, '#FF0D72', '#0DC2FF', '#0DFF72', '#F538FF', '#FF8E0D', '#FFE138', '#3877FF', '#666666' // 8번: 회색(방해블록)
];

// 블록 모양 정의
function createPiece(type) {
    if (type === 'I') return [[0, 1, 0, 0],[0, 1, 0, 0],[0, 1, 0, 0],[0, 1, 0, 0]];
    if (type === 'L') return [[0, 2, 0],[0, 2, 0],[0, 2, 2]];
    if (type === 'J') return [[0, 3, 0],[0, 3, 0],[3, 3, 0]];
    if (type === 'O') return [[4, 4],[4, 4]];
    if (type === 'Z') return [[5, 5, 0],[0, 5, 5],[0, 0, 0]];
    if (type === 'S') return [[0, 6, 6],[6, 6, 0],[0, 0, 0]];
    if (type === 'T') return [[0, 7, 0],[7, 7, 7],[0, 0, 0]];
}

// 2차원 배열 생성
function createMatrix(w, h) {
    const matrix = [];
    while (h--) matrix.push(new Array(w).fill(0));
    return matrix;
}

// --- 2. 테트리스 인스턴스 (플레이어 & AI 공용) ---
class Tetris {
    constructor(elementId, nextId, holdId = null, isAI = false) {
        this.canvas = document.getElementById(elementId);
        this.context = this.canvas.getContext('2d');
        this.nextCanvas = document.getElementById(nextId);
        this.nextContext = this.nextCanvas.getContext('2d');
        
        // Hold 캔버스 연결
        if (holdId) {
            this.holdCanvas = document.getElementById(holdId);
            this.holdContext = this.holdCanvas.getContext('2d');
            this.holdContext.scale(20, 20);
        } else {
            this.holdCanvas = null;
        }
        
        this.context.scale(20, 20);
        this.nextContext.scale(20, 20);

        this.arena = createMatrix(12, 20);
        this.player = {
            pos: {x: 0, y: 0},
            matrix: null,
            score: 0,
            level: 0,
            lines: 0,
            holdMatrix: null,
            nextQueue: [],
            canHold: true,
            garbageQueue: 0,
            isGameOver: false,
            moveCounter: 0, 
            moveInterval: 200,
        };

        // 7-Bag 시스템을 위한 가방 배열
        this.bag = []; 

        this.isAI = isAI;
        this.dropCounter = 0;
        this.dropInterval = 1000;
    }

    // 초기화
    reset() {
        this.arena.forEach(row => row.fill(0));
        this.player.score = 0;
        this.player.lines = 0;
        this.player.level = 0;
        this.player.garbageQueue = 0;
        this.player.isGameOver = false;
        this.player.holdMatrix = null;
        this.player.nextQueue = [];
        this.player.canHold = true;
        this.dropInterval = 1000;
        
        // 리셋 시 가방도 비워줌
        this.bag = []; 
        
        this.spawnPiece();
    }

    spawnPiece() {
        // Next 큐 관리
        if (this.player.nextQueue.length === 0) {
            while (this.player.nextQueue.length < 3) this.player.nextQueue.push(this.getRandomPiece());
        }
        this.player.matrix = this.player.nextQueue.shift();
        this.player.nextQueue.push(this.getRandomPiece());

        // 위치 초기화
        this.player.pos.y = 0;
        this.player.pos.x = (this.arena[0].length / 2 | 0) - (this.player.matrix[0].length / 2 | 0);
        this.player.canHold = true;

        // 생성하자마자 충돌하면 게임 오버
        if (this.collide(this.arena, this.player)) {
            this.player.isGameOver = true;
            if (!this.isAI) handleGameOver("LOSE"); // 플레이어가 죽으면 패배
            else handleGameOver("WIN"); // AI가 죽으면 승리
        }

        // AI라면 여기서 생각 시작
        if (this.isAI && !this.player.isGameOver) {
            this.aiThink();
        }
    }

    // [누락되었던 함수 추가됨!] 7개 블록을 섞어서 가방 채우기
    generateBag() {
        const pieces = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
        // 피셔-예이츠 셔플 알고리즘
        for (let i = pieces.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
        }
        return pieces;
    }

    // 가방에서 하나씩 꺼내 씀
    getRandomPiece() {
        if (this.bag.length === 0) {
            this.bag = this.generateBag();
        }
        const type = this.bag.pop();
        return createPiece(type);
    }

    // 그리기 함수
    draw() {
        this.context.fillStyle = '#000';
        this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        this.drawGrid();
        this.drawMatrix(this.arena, {x: 0, y: 0}, this.context);
        
        if (!this.player.isGameOver) {
            // 고스트
            const ghost = { pos: { ...this.player.pos }, matrix: this.player.matrix };
            while (!this.collide(this.arena, ghost)) ghost.pos.y++;
            ghost.pos.y--;
            this.drawMatrix(ghost.matrix, ghost.pos, this.context, true);

            // 실제 블록
            this.drawMatrix(this.player.matrix, this.player.pos, this.context);
        }

        // Next 그리기
        this.nextContext.fillStyle = '#111';
        this.nextContext.fillRect(0, 0, this.nextCanvas.width, this.nextCanvas.height);
        if (this.player.nextQueue.length > 0) {
            const nextM = this.player.nextQueue[0];
            const offset = { x: (4 - nextM[0].length)/2, y: (4 - nextM.length)/2 };
            this.drawMatrix(nextM, offset, this.nextContext);
        }

        // Hold 그리기
        if (this.holdCanvas) {
            this.holdContext.fillStyle = '#111';
            this.holdContext.fillRect(0, 0, this.holdCanvas.width, this.holdCanvas.height);
            
            if (this.player.holdMatrix) {
                const holdM = this.player.holdMatrix;
                const offset = { 
                    x: (4 - holdM[0].length) / 2, 
                    y: (4 - holdM.length) / 2 
                };
                this.drawMatrix(holdM, offset, this.holdContext);
            }
        }
    }

    drawGrid() {
        this.context.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        this.context.lineWidth = 0.05;
        for (let x = 0; x <= 12; x++) {
            this.context.beginPath(); this.context.moveTo(x, 0); this.context.lineTo(x, 20); this.context.stroke();
        }
        for (let y = 0; y <= 20; y++) {
            this.context.beginPath(); this.context.moveTo(0, y); this.context.lineTo(12, y); this.context.stroke();
        }
    }

    drawMatrix(matrix, offset, ctx, isGhost = false) {
        matrix.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value !== 0) {
                    ctx.fillStyle = isGhost ? 'rgba(255, 255, 255, 0.2)' : colors[value];
                    ctx.fillRect(x + offset.x + 0.05, y + offset.y + 0.05, 0.9, 0.9);
                    if (!isGhost) {
                        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
                        ctx.lineWidth = 0.05;
                        ctx.strokeRect(x + offset.x, y + offset.y, 1, 1);
                    }
                }
            });
        });
    }

    collide(arena, player) {
        const [m, o] = [player.matrix, player.pos];
        for (let y = 0; y < m.length; ++y) {
            for (let x = 0; x < m[y].length; ++x) {
                if (m[y][x] !== 0 && (arena[y + o.y] && arena[y + o.y][x + o.x]) !== 0) return true;
            }
        }
        return false;
    }

    merge(arena, player) {
        player.matrix.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value !== 0) arena[y + player.pos.y][x + player.pos.x] = value;
            });
        });
    }

    rotate(matrix, dir) {
        for (let y = 0; y < matrix.length; ++y) {
            for (let x = 0; x < y; ++x) {
                [matrix[x][y], matrix[y][x]] = [matrix[y][x], matrix[x][y]];
            }
        }
        if (dir > 0) matrix.forEach(row => row.reverse());
        else matrix.reverse();
    }

    // 로직: 블록 내리기
    drop() {
        this.player.pos.y++;
        if (this.collide(this.arena, this.player)) {
            this.player.pos.y--;
            this.merge(this.arena, this.player);
            
            // 줄 삭제 및 공격 처리
            const cleared = this.arenaSweep();
            
            // [방해 블록 생성 로직]
            if (gameMode === 'pvai' && cleared > 0) {
                const target = this.isAI ? localPlayer : aiPlayer;
                // 공격량: 1줄=0, 2줄=1, 3줄=2, 4줄=4 (테트리스 보너스)
                let damage = 0;
                if (cleared === 2) damage = 1;
                else if (cleared === 3) damage = 2;
                else if (cleared >= 4) damage = 4;

                if (damage > 0) target.player.garbageQueue += damage;
            }
            
            this.processGarbage();
            this.spawnPiece();
            this.updateScore();
        }
        this.dropCounter = 0;
    }

    // 줄 삭제 및 점수/레벨 관리
    arenaSweep() {
        let rowCount = 0;
        outer: for (let y = this.arena.length - 1; y > 0; --y) {
            for (let x = 0; x < this.arena[y].length; ++x) {
                if (this.arena[y][x] === 0) continue outer;
            }
            const row = this.arena.splice(y, 1)[0].fill(0);
            this.arena.unshift(row);
            ++y;
            rowCount++;
        }

        if (rowCount > 0) {
            this.player.lines += rowCount;
            const lineScores = [0, 40, 100, 300, 1200];
            this.player.score += lineScores[rowCount] * (this.player.level + 1);

            const newLevel = Math.floor(this.player.lines / 10);
            if (newLevel > this.player.level) {
                this.player.level = newLevel;
                if (!this.isAI) { 
                    this.dropInterval = Math.max(100, 1000 - (this.player.level * 50)); 
                }
            }
        }
        
        return rowCount;
    }

    // 회색 블록 솟아오르기
    processGarbage() {
        while (this.player.garbageQueue > 0) {
            this.player.garbageQueue--;
            this.arena.shift(); 
            const row = new Array(12).fill(8); // 8번 컬러(회색)
            row[Math.random() * 12 | 0] = 0;   // 구멍 뚫기
            this.arena.push(row); 
        }
    }

    updateScore() {
        if (!this.isAI) {
            document.getElementById('score').innerText = this.player.score;
            document.getElementById('level').innerText = this.player.lines;
        }
    }

    // 이동/조작 래퍼 함수
    move(dir) {
        this.player.pos.x += dir;
        if (this.collide(this.arena, this.player)) this.player.pos.x -= dir;
    }

    playerRotate(dir) {
        const pos = this.player.pos.x;
        let offset = 1;
        this.rotate(this.player.matrix, dir);
        while (this.collide(this.arena, this.player)) {
            this.player.pos.x += offset;
            offset = -(offset + (offset > 0 ? 1 : -1));
            if (offset > this.player.matrix[0].length) {
                this.rotate(this.player.matrix, -dir);
                this.player.pos.x = pos;
                return;
            }
        }
    }

    // --- 3. AI 로직 ---
    aiThink() {
        let bestScore = -999999;
        let bestMove = { x: 0, r: 0 };

        for (let r = 0; r < 4; r++) {
            const originalMatrix = JSON.parse(JSON.stringify(this.player.matrix));
            for(let i=0; i<r; i++) this.rotate(this.player.matrix, 1);
            
            for (let x = -5; x < 15; x++) {
                this.player.pos.x = x;
                
                if (this.collide(this.arena, this.player)) continue;

                const ghostPos = { x: x, y: this.player.pos.y };
                while (!this.collide(this.arena, { pos: ghostPos, matrix: this.player.matrix })) {
                    ghostPos.y++;
                }
                ghostPos.y--;

                const score = this.evaluateGrid(this.arena, this.player.matrix, ghostPos, aiDiff);
                
                if (score > bestScore) {
                    bestScore = score;
                    bestMove = { x: x, r: r };
                }
            }
            this.player.matrix = originalMatrix;
            this.player.pos.x = (this.arena[0].length / 2 | 0) - (this.player.matrix[0].length / 2 | 0);
        }

        this.aiPlan = bestMove;
    }

    evaluateGrid(arena, piece, pos, difficulty) {
        let aggregateHeight = 0;
        let holes = 0;
        let completeLines = 0;
        let bumpiness = 0;

        const testArena = arena.map(row => [...row]);
        piece.forEach((row, y) => {
            row.forEach((val, x) => {
                if (val !== 0) testArena[y + pos.y][x + pos.x] = val;
            });
        });

        let heights = new Array(12).fill(0);
        for (let x = 0; x < 12; x++) {
            for (let y = 0; y < 20; y++) {
                if (testArena[y][x] !== 0) {
                    heights[x] = 20 - y;
                    break;
                }
            }
        }
        
        for (let x = 0; x < 12; x++) {
            let blockFound = false;
            for (let y = 0; y < 20; y++) {
                if (testArena[y][x] !== 0) blockFound = true;
                else if (blockFound && testArena[y][x] === 0) holes++;
            }
        }

        testArena.forEach(row => {
            if (row.every(val => val !== 0)) completeLines++;
        });

        for (let x = 0; x < 11; x++) {
            bumpiness += Math.abs(heights[x] - heights[x+1]);
        }
        
        aggregateHeight = heights.reduce((a, b) => a + b, 0);

        let wHeight, wLines, wHoles, wBump;

        if (difficulty === 'hell') {
            wHeight = -0.51; wLines = 0.76; wHoles = -0.36; wBump = -0.18;
        } else if (difficulty === 'hard') {
            wHeight = -0.51; wLines = 0.76; wHoles = -0.35; wBump = -0.18;
        } else if (difficulty === 'normal') {
            wHeight = -0.5; wLines = 0.7; wHoles = -0.2; wBump = -0.1;
        } else {
            wHeight = -0.3; wLines = 1.0; wHoles = -0.05; wBump = -0.05;
        }

        return (aggregateHeight * wHeight) + (completeLines * wLines) + (holes * wHoles) + (bumpiness * wBump);
    }

    aiMove() {
        if (!this.aiPlan) return;

        if (this.aiPlan.r > 0) {
            this.playerRotate(1);
            this.aiPlan.r--;
            return;
        }

        if (this.player.pos.x < this.aiPlan.x) {
            this.move(1);
        } else if (this.player.pos.x > this.aiPlan.x) {
            this.move(-1);
        } else {
            this.dropCounter = 9999; 
        }
    }
}

// --- 4. 게임 제어 및 메뉴 ---

const localPlayer = new Tetris('tetris', 'next', 'hold'); 
const aiPlayer = new Tetris('ai-tetris', 'ai-next', null, true); 

let gameMode = 'menu';
let aiDiff = 'normal';
let lastTime = 0;
let animationId = null;
let isPaused = false;

const overlay = document.getElementById('overlay');
const menuMain = document.getElementById('menu-main');
const menuMode = document.getElementById('menu-mode');
const menuDiff = document.getElementById('menu-diff');
const menuGameOver = document.getElementById('menu-gameover');
const aiColumn = document.getElementById('ai-container');
const aiTitle = document.getElementById('ai-title');
const menuPause = document.getElementById('menu-pause');

function showMainMenu() {
    gameMode = 'menu';
    isPaused = false;
    cancelAnimationFrame(animationId); 

    overlay.classList.remove('hidden');
    menuMain.classList.remove('hidden');
    document.getElementById('overlay-title').classList.remove('hidden');

    menuMode.classList.add('hidden');
    menuDiff.classList.add('hidden');
    menuGameOver.classList.add('hidden');
    menuPause.classList.add('hidden');
    aiColumn.classList.add('hidden');

    // 플레이어 초기화
    localPlayer.arena.forEach(row => row.fill(0)); 
    localPlayer.player.matrix = null;
    localPlayer.player.holdMatrix = null;
    localPlayer.player.nextQueue = [];
    localPlayer.player.score = 0;
    localPlayer.player.level = 0;
    
    localPlayer.context.fillStyle = '#000';
    localPlayer.context.fillRect(0, 0, localPlayer.canvas.width, localPlayer.canvas.height);
    
    if (localPlayer.holdContext) {
        localPlayer.holdContext.fillStyle = '#111';
        localPlayer.holdContext.fillRect(0, 0, localPlayer.holdCanvas.width, localPlayer.holdCanvas.height);
    }
    localPlayer.nextContext.fillStyle = '#111';
    localPlayer.nextContext.fillRect(0, 0, localPlayer.nextCanvas.width, localPlayer.nextCanvas.height);

    document.getElementById('score').innerText = '0';
    document.getElementById('level').innerText = '0';

    // AI 초기화
    aiPlayer.arena.forEach(row => row.fill(0));
    aiPlayer.player.matrix = null;
    
    aiPlayer.context.fillStyle = '#000';
    aiPlayer.context.fillRect(0, 0, aiPlayer.canvas.width, aiPlayer.canvas.height);
    aiPlayer.nextContext.fillStyle = '#111';
    aiPlayer.nextContext.fillRect(0, 0, aiPlayer.nextCanvas.width, aiPlayer.nextCanvas.height);
}

function showModeSelect() {
    menuMain.classList.add('hidden');
    menuMode.classList.remove('hidden');
    menuDiff.classList.add('hidden');
}

function showDifficulty() {
    menuMode.classList.add('hidden');
    menuDiff.classList.remove('hidden');
}

function togglePause() {
    if (gameMode === 'menu' || localPlayer.player.isGameOver) return;

    isPaused = !isPaused;

    if (isPaused) {
        overlay.classList.remove('hidden');
        menuPause.classList.remove('hidden'); 
        
        menuMain.classList.add('hidden');
        menuMode.classList.add('hidden');
        menuDiff.classList.add('hidden');
        menuGameOver.classList.add('hidden');
        
        document.getElementById('overlay-title').classList.add('hidden');
        cancelAnimationFrame(animationId);
    } else {
        overlay.classList.add('hidden');
        menuPause.classList.add('hidden');
        document.getElementById('overlay-title').classList.remove('hidden');
        update();
    }
}

function startGame(mode, difficulty = 'normal') {
    gameMode = mode;
    overlay.classList.add('hidden');
    menuPause.classList.add('hidden');
    
    localPlayer.reset();
    
    const scoreBox = document.getElementById('score-box');
    const levelBox = document.getElementById('level-box');

    if (mode === 'pvai') {
        aiDiff = difficulty;
        aiPlayer.reset();
        aiColumn.classList.remove('hidden');
        aiTitle.innerText = `AI (${difficulty.toUpperCase()})`;

        scoreBox.style.visibility = 'hidden';
        levelBox.style.visibility = 'hidden';
        
        if (difficulty === 'easy') {
            aiPlayer.dropInterval = 2000;
            aiPlayer.player.moveInterval = 800;
        } else if (difficulty === 'normal') {
            aiPlayer.dropInterval = 1000;
            aiPlayer.player.moveInterval = 300;
        } else if (difficulty === 'hard') {
            aiPlayer.dropInterval = 300;
            aiPlayer.player.moveInterval = 80;
        } else if (difficulty === 'hell') {
            aiPlayer.dropInterval = 50;
            aiPlayer.player.moveInterval = 0;
        }
        
    } else {
        aiColumn.classList.add('hidden');
        scoreBox.style.visibility = 'visible';
        levelBox.style.visibility = 'visible';
    }
    
    isPaused = false;
    update();
}

function handleGameOver(result) {
    if (gameMode === 'gameover') return;

    gameMode = 'gameover'; 

    overlay.classList.remove('hidden');
    menuMain.classList.add('hidden');
    menuMode.classList.add('hidden');
    menuDiff.classList.add('hidden');
    menuPause.classList.add('hidden');
    menuGameOver.classList.remove('hidden');

    const resultText = document.getElementById('game-result');
    if (!result) { 
        resultText.innerText = "GAME OVER";
        resultText.style.color = "white";
    } else {
        if (result === "WIN") {
            resultText.innerText = "YOU WIN!";
            resultText.style.color = "#0DFF72";
        } else {
            resultText.innerText = "YOU LOSE";
            resultText.style.color = "#FF0D72";
        }
    }
    
    document.getElementById('final-score').innerText = localPlayer.player.score;
    cancelAnimationFrame(animationId);
}

function update(time = 0) {
    if (gameMode === 'menu' || isPaused || gameMode === 'gameover') return;

    const deltaTime = time - lastTime;
    lastTime = time;

    // 플레이어
    if (!localPlayer.player.isGameOver) {
        localPlayer.dropCounter += deltaTime;
        if (localPlayer.dropCounter > localPlayer.dropInterval) {
            localPlayer.drop();
        }
    }

    // AI
    if (gameMode === 'pvai' && !aiPlayer.player.isGameOver) {
        aiPlayer.dropCounter += deltaTime;
        if (aiPlayer.dropCounter > aiPlayer.dropInterval) {
            aiPlayer.drop();
        }

        aiPlayer.player.moveCounter += deltaTime;
        
        if (aiPlayer.player.moveInterval > 0) {
            if (aiPlayer.player.moveCounter > aiPlayer.player.moveInterval) {
                aiPlayer.aiMove();
                aiPlayer.player.moveCounter = 0;
            }
        } else {
            for(let i=0; i<5; i++) aiPlayer.aiMove(); 
        }
    }

    localPlayer.draw();
    if (gameMode === 'pvai') aiPlayer.draw();

    animationId = requestAnimationFrame(update);
}

document.addEventListener('keydown', event => {
    if (gameMode === 'menu' || gameMode === 'gameover') return;

    if (event.keyCode === 80) { 
        togglePause();
    }
    if (isPaused || localPlayer.player.isGameOver) return;

    if (event.keyCode === 37) localPlayer.move(-1);
    else if (event.keyCode === 39) localPlayer.move(1);
    else if (event.keyCode === 40) localPlayer.drop();
    else if (event.keyCode === 38) localPlayer.playerRotate(1);
    else if (event.keyCode === 32) { // Space Hard Drop
        while (!localPlayer.collide(localPlayer.arena, localPlayer.player)) {
            localPlayer.player.pos.y++;
        }
        localPlayer.player.pos.y--;
        localPlayer.merge(localPlayer.arena, localPlayer.player);
        
        const cleared = localPlayer.arenaSweep();
        if (gameMode === 'pvai' && cleared > 0) {
             let damage = 0;
             if (cleared === 2) damage = 1;
             else if (cleared === 3) damage = 2;
             else if (cleared >= 4) damage = 4;
             if (damage > 0) aiPlayer.player.garbageQueue += damage;
        }
        localPlayer.processGarbage();
        localPlayer.spawnPiece();
        localPlayer.updateScore();
        localPlayer.dropCounter = 0;
    } 
    else if (event.keyCode === 67 || event.keyCode === 16) { 
        handleHold(localPlayer);
    }
});

function handleHold(agent) {
    if (!agent.player.canHold) return;
    const currentMatrix = agent.player.matrix;
    if (agent.player.holdMatrix === null) {
        agent.player.holdMatrix = currentMatrix;
        agent.spawnPiece();
    } else {
        const temp = agent.player.matrix;
        agent.player.matrix = agent.player.holdMatrix;
        agent.player.holdMatrix = temp;
        agent.player.pos.y = 0;
        agent.player.pos.x = (agent.arena[0].length / 2 | 0) - (agent.player.matrix[0].length / 2 | 0);
    }
    agent.player.canHold = false;
    
    const hCtx = document.getElementById(agent.isAI ? 'ai-next' : 'hold').getContext('2d'); 
}

showMainMenu();