/* The contact form. GitHub Pages can't send email, so Web3Forms (web3forms.com) passes each message on.
   data-key on the <form> is the Web3Forms access key: it is tied to one inbox and is meant to be public.
   While data-key is empty the button stays off, so nobody can write a message that goes nowhere. */
(function () {
  'use strict';
  var form = document.getElementById('contact'), key = form.getAttribute('data-key').trim();
  var btn = form.querySelector('button'), status = form.querySelector('.ct-status'), LABEL = btn.textContent;
  if (!key) { btn.disabled = true; status.textContent = 'This form isn’t switched on yet.'; return; }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (btn.disabled) return;
    var v = form.elements;
    btn.disabled = true; btn.textContent = 'Sending…'; status.textContent = '';
    fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: key,
        subject: 'Britain Elects website: ' + v.topic.value,
        from_name: 'Britain Elects website',
        name: v.name.value, email: v.email.value, message: v.message.value,
        botcheck: v.botcheck.checked
      })
    }).then(function (r) { return r.json().then(function (d) { if (!r.ok || !d.success) throw new Error(d.message); }); })
      .then(function () {
        var done = document.createElement('p');
        done.className = 'ct-done'; done.tabIndex = -1; done.setAttribute('role', 'status');
        done.textContent = 'Thanks, your message has been sent.';
        form.replaceWith(done); done.focus();
      }).catch(function () {
        btn.disabled = false; btn.textContent = LABEL;
        status.textContent = 'Sorry, your message didn’t send. It’s still here, so please try again in a moment.';
      });
  });
})();
