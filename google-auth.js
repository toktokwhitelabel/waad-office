// دخول سريع بحساب جوجل — بيستخدم نفس Firebase Auth بتاع المكتب
// (فارس مسجل بالفعل على tuktuk7ba@gmail.com، فالدخول بيوصل على نفس حسابه وأرقامه)
import { auth } from './data.js';
import { GoogleAuthProvider, signInWithPopup } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

function mount() {
  const card = document.querySelector('.auth-card');
  const form = document.getElementById('authForm');
  if (!card || !form || document.getElementById('googleBtn')) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'googleBtn';
  btn.className = 'btn';
  btn.style.width = '100%';
  btn.style.marginTop = '10px';
  btn.style.background = '#16283F';
  btn.style.color = '#E8EEF6';
  btn.style.border = '1px solid rgba(0,174,239,.35)';
  btn.style.fontWeight = '700';
  btn.textContent = 'الدخول بحساب جوجل';
  form.insertAdjacentElement('afterend', btn);

  btn.addEventListener('click', async () => {
    const msg = document.getElementById('authMsg');
    btn.disabled = true;
    btn.textContent = 'بيفتح جوجل…';
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (e) {
      if (msg) {
        msg.hidden = false;
        msg.textContent = 'الدخول بجوجل ما كملش: ' + (e && e.code ? e.code : e);
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'الدخول بحساب جوجل';
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount);
} else {
  mount();
}
