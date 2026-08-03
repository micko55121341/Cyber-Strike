/* ==========================================================================
   CYBERSTRIKE - PILOT SIGN UP & LOG IN INTERFACE MODULE (signup_interface.js)
   ========================================================================== */

class AccountSystem {
  constructor() {
    this.STORAGE_KEY_ACCOUNTS = 'cyberstrike_accounts_v1';
    this.STORAGE_KEY_ACTIVE = 'cyberstrike_active_user_v1';
  }

  getAccounts() {
    try {
      return JSON.parse(localStorage.getItem(this.STORAGE_KEY_ACCOUNTS)) || [];
    } catch (e) {
      return [];
    }
  }

  saveAccounts(accounts) {
    localStorage.setItem(this.STORAGE_KEY_ACCOUNTS, JSON.stringify(accounts));
  }

  getActiveUser() {
    try {
      return JSON.parse(localStorage.getItem(this.STORAGE_KEY_ACTIVE)) || null;
    } catch (e) {
      return null;
    }
  }

  setActiveUser(user) {
    if (user) {
      localStorage.setItem(this.STORAGE_KEY_ACTIVE, JSON.stringify(user));
    } else {
      localStorage.removeItem(this.STORAGE_KEY_ACTIVE);
    }
  }

  register(callsign, email, password, avatar) {
    const accounts = this.getAccounts();
    const cleanCallsign = callsign.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (accounts.some(acc => acc.callsign.toLowerCase() === cleanCallsign.toLowerCase())) {
      return { success: false, message: 'Pilot callsign is already registered.' };
    }
    if (accounts.some(acc => acc.email.toLowerCase() === cleanEmail)) {
      return { success: false, message: 'An account with this email already exists.' };
    }

    const newUser = {
      id: 'pilot_' + Date.now(),
      callsign: cleanCallsign,
      email: cleanEmail,
      password: password,
      avatar: avatar || '⚡ PLASMA-STRIKER',
      createdAt: new Date().toISOString(),
      highScore: 0,
      missionsPlayed: 0,
      highestWave: 1,
      bossesKilled: 0,
      matchHistory: []
    };

    accounts.push(newUser);
    this.saveAccounts(accounts);
    this.setActiveUser(newUser);
    return { success: true, user: newUser };
  }

  login(identifier, password) {
    const accounts = this.getAccounts();
    const cleanId = identifier.trim().toLowerCase();

    const user = accounts.find(acc => 
      acc.callsign.toLowerCase() === cleanId || acc.email.toLowerCase() === cleanId
    );

    if (!user) {
      return { success: false, message: 'Pilot account not found. Please check callsign/email.' };
    }

    if (user.password !== password) {
      return { success: false, message: 'Invalid security passcode.' };
    }

    this.setActiveUser(user);
    return { success: true, user };
  }

  logout() {
    this.setActiveUser(null);
  }

  recordMatch(score, waveReached, bossesKilledCount = 0) {
    const currentUser = this.getActiveUser();
    if (!currentUser) return;

    const accounts = this.getAccounts();
    const userIndex = accounts.findIndex(acc => acc.id === currentUser.id);
    if (userIndex === -1) return;

    const user = accounts[userIndex];
    user.missionsPlayed = (user.missionsPlayed || 0) + 1;
    if (score > (user.highScore || 0)) user.highScore = score;
    if (waveReached > (user.highestWave || 1)) user.highestWave = waveReached;
    user.bossesKilled = (user.bossesKilled || 0) + bossesKilledCount;

    if (!user.matchHistory) user.matchHistory = [];
    user.matchHistory.unshift({
      date: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' (' + new Date().toLocaleDateString() + ')',
      score: score,
      wave: waveReached
    });
    user.matchHistory = user.matchHistory.slice(0, 8); // Keep latest 8 records

    accounts[userIndex] = user;
    this.saveAccounts(accounts);
    this.setActiveUser(user);
  }
}

// Global Account Engine Instance
window.accountSystem = new AccountSystem();

// Account Modal & UI Handlers
let elAccountModal = null;
let elAccountToast = null;

window.openAccountModal = function() {
  elAccountModal = document.getElementById('account-modal');
  if (!elAccountModal) return;
  if (typeof playSound === 'function') playSound('powerup');
  elAccountModal.classList.remove('hidden');

  const user = window.accountSystem.getActiveUser();
  if (user) {
    switchAuthTab('profile');
  } else {
    switchAuthTab('login');
  }
};

window.closeAccountModal = function() {
  elAccountModal = document.getElementById('account-modal');
  if (!elAccountModal) return;
  elAccountModal.classList.add('hidden');
  hideAccountToast();
};

window.switchAuthTab = function(tab) {
  hideAccountToast();

  const btnLogin = document.getElementById('tab-btn-login');
  const btnSignup = document.getElementById('tab-btn-signup');
  const btnProfile = document.getElementById('tab-btn-profile');

  const formLogin = document.getElementById('auth-form-login');
  const formSignup = document.getElementById('auth-form-signup');
  const viewProfile = document.getElementById('auth-view-profile');

  const modalTitle = document.getElementById('account-modal-title');
  const modalSubtitle = document.getElementById('account-modal-subtitle');

  const user = window.accountSystem.getActiveUser();

  // Show/Hide profile tab depending on login state
  if (user) {
    if (btnProfile) btnProfile.classList.remove('hidden');
  } else {
    if (btnProfile) btnProfile.classList.add('hidden');
    if (tab === 'profile') tab = 'login';
  }

  // Deactivate all
  [btnLogin, btnSignup, btnProfile].forEach(b => b && b.classList.remove('active-tab'));
  [formLogin, formSignup, viewProfile].forEach(f => f && f.classList.add('hidden'));

  if (tab === 'login') {
    if (btnLogin) btnLogin.classList.add('active-tab');
    if (formLogin) formLogin.classList.remove('hidden');
    if (modalTitle) modalTitle.textContent = 'PILOT IDENTIFICATION';
    if (modalSubtitle) modalSubtitle.textContent = 'Authenticate to access your combat registry & track career stats';
  } else if (tab === 'signup') {
    if (btnSignup) btnSignup.classList.add('active-tab');
    if (formSignup) formSignup.classList.remove('hidden');
    if (modalTitle) modalTitle.textContent = 'REGISTER PILOT ACCOUNT';
    if (modalSubtitle) modalSubtitle.textContent = 'Create a new pilot record to save scores & combat achievements';
  } else if (tab === 'profile') {
    if (btnProfile) btnProfile.classList.add('active-tab');
    if (viewProfile) viewProfile.classList.remove('hidden');
    if (modalTitle) modalTitle.textContent = 'PILOT DOSSIER';
    if (modalSubtitle) modalSubtitle.textContent = 'Active combat stats & high score registry';
    renderProfileView();
  }
};

window.togglePasswordVisibility = function(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    btn.textContent = '🙈';
  } else {
    input.type = 'password';
    btn.textContent = '👁️';
  }
};

function showAccountToast(msg, type = 'error') {
  elAccountToast = document.getElementById('account-toast');
  if (!elAccountToast) return;
  elAccountToast.textContent = msg;
  elAccountToast.className = `account-toast toast-${type}`;
  elAccountToast.classList.remove('hidden');
}

function hideAccountToast() {
  elAccountToast = document.getElementById('account-toast');
  if (!elAccountToast) return;
  elAccountToast.classList.add('hidden');
}

window.handleLoginSubmit = function(e) {
  e.preventDefault();
  const idVal = document.getElementById('login-email').value;
  const passVal = document.getElementById('login-password').value;

  const res = window.accountSystem.login(idVal, passVal);
  if (!res.success) {
    if (typeof playSound === 'function') playSound('hit');
    showAccountToast(res.message, 'error');
  } else {
    if (typeof playSound === 'function') playSound('powerup');
    showAccountToast(`Welcome back, Commander ${res.user.callsign}! Authentication successful.`, 'success');
    updatePilotHUD();
    setTimeout(() => {
      switchAuthTab('profile');
    }, 600);
  }
};

window.handleSignUpSubmit = function(e) {
  e.preventDefault();
  const callsign = document.getElementById('signup-callsign').value;
  const email = document.getElementById('signup-email').value;
  const password = document.getElementById('signup-password').value;
  const confirmPassword = document.getElementById('signup-confirm-password').value;
  
  const avatarRadio = document.querySelector('input[name="signup-avatar"]:checked');
  const avatar = avatarRadio ? avatarRadio.value : '⚡ PLASMA-STRIKER';

  if (password !== confirmPassword) {
    if (typeof playSound === 'function') playSound('hit');
    showAccountToast('Passcodes do not match. Please verify and try again.', 'error');
    return;
  }

  const res = window.accountSystem.register(callsign, email, password, avatar);
  if (!res.success) {
    if (typeof playSound === 'function') playSound('hit');
    showAccountToast(res.message, 'error');
  } else {
    if (typeof playSound === 'function') playSound('powerup');
    showAccountToast(`Pilot account created successfully for ${res.user.callsign}!`, 'success');
    updatePilotHUD();
    setTimeout(() => {
      switchAuthTab('profile');
    }, 600);
  }
};

window.handleLogout = function() {
  window.accountSystem.logout();
  if (typeof playSound === 'function') playSound('warning');
  updatePilotHUD();
  switchAuthTab('login');
};

function renderProfileView() {
  const user = window.accountSystem.getActiveUser();
  if (!user) return;

  const elCallsign = document.getElementById('profile-callsign');
  const elEmail = document.getElementById('profile-email');
  const elAvatar = document.getElementById('profile-avatar-icon');
  const elRank = document.getElementById('profile-rank');
  const elHighScoreVal = document.getElementById('profile-highscore');
  const elMissions = document.getElementById('profile-missions');
  const elMaxWave = document.getElementById('profile-maxwave');
  const elBossKills = document.getElementById('profile-bosskills');
  const elHistoryList = document.getElementById('match-history-list');

  if (elCallsign) elCallsign.textContent = user.callsign.toUpperCase();
  if (elEmail) elEmail.textContent = user.email;
  if (elAvatar) elAvatar.textContent = user.avatar.split(' ')[0] || '⚡';
  
  // Calculate Rank
  let rankStr = 'RANK: CYBER RECRUIT';
  if (user.highScore >= 10000) rankStr = 'RANK: ACE COMBATANT';
  else if (user.highScore >= 5000) rankStr = 'RANK: VETERAN PILOT';
  else if (user.highScore >= 2000) rankStr = 'RANK: CYBER CADET';
  if (elRank) elRank.textContent = rankStr;

  if (elHighScoreVal) elHighScoreVal.textContent = (user.highScore || 0).toLocaleString();
  if (elMissions) elMissions.textContent = user.missionsPlayed || 0;
  if (elMaxWave) elMaxWave.textContent = `WAVE ${user.highestWave || 1}`;
  if (elBossKills) elBossKills.textContent = user.bossesKilled || 0;

  // Render Combat History
  if (elHistoryList) {
    if (!user.matchHistory || user.matchHistory.length === 0) {
      elHistoryList.innerHTML = '<div class="empty-history">No combat missions recorded yet. Enter combat to build your career record!</div>';
    } else {
      elHistoryList.innerHTML = user.matchHistory.map(item => `
        <div class="history-item">
          <span style="color: var(--text-muted);">${item.date}</span>
          <span>WAVE ${item.wave}</span>
          <span style="color: var(--neon-cyan); font-weight: 800;">${item.score.toLocaleString()} PTS</span>
        </div>
      `).join('');
    }
  }
}

function updatePilotHUD() {
  const user = window.accountSystem.getActiveUser();
  const btnAccount = document.getElementById('btn-account');
  const pilotLabel = document.getElementById('hud-pilot-label');
  const elHighScore = document.getElementById('hud-highscore');

  if (user) {
    if (btnAccount) btnAccount.textContent = `👤 ${user.callsign.toUpperCase()}`;
    if (pilotLabel) pilotLabel.textContent = `${user.callsign} / HIGH SCORE`;
    // Sync high score variable
    if (typeof highScore !== 'undefined' && user.highScore > highScore) {
      highScore = user.highScore;
      localStorage.setItem('cyberstrike_highscore', highScore);
      if (elHighScore) elHighScore.textContent = highScore.toLocaleString();
    }
  } else {
    if (btnAccount) btnAccount.textContent = '👤 SIGN IN / LOG IN';
    if (pilotLabel) pilotLabel.textContent = 'GUEST / HIGH SCORE';
  }
}

// Global Avatar Selector Listener
document.addEventListener('click', (e) => {
  const avatarOption = e.target.closest('.avatar-option');
  if (avatarOption) {
    document.querySelectorAll('.avatar-option').forEach(opt => opt.classList.remove('active-avatar'));
    avatarOption.classList.add('active-avatar');
    const radio = avatarOption.querySelector('input[type="radio"]');
    if (radio) radio.checked = true;
  }
});

// Sync HUD on document ready
document.addEventListener('DOMContentLoaded', () => {
  updatePilotHUD();
});
