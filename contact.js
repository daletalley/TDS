/* Sends through the form's data-endpoint; falls back to an email draft if delivery is not confirmed. See README.md. */
(() => {
  const recipient = 'dale@talleydigitalstudio.com';
  const interests = { refresh: 'Website refresh', plan: 'Monthly plan', website: 'New website', automation: 'Business automation', software: 'Custom software', support: 'Existing project support', unsure: 'Help defining a project' };
  const relayOrigin = 'https://api.web3forms.com';
  const controllers = new Set();
  const subjectFor = payload => payload.source === '/automate' ? 'Automation workflow inquiry' : 'Project inquiry — Talley Digital Studio';
  document.querySelectorAll('[data-contact-form]').forEach((form, index) => {
    const status = form.querySelector('[data-contact-status]');
    const submit = form.querySelector('[type="submit"]');
    const initialLabel = submit.innerHTML;
    submit.disabled = false;
    let draft;
    let pending = false;
    form.noValidate = true;
    const clearError = field => {
      field.setCustomValidity('');
      field.removeAttribute('aria-invalid');
      const errorId = `${field.id}-error`;
      document.getElementById(errorId)?.remove();
      const ids = (field.getAttribute('aria-describedby') || '').split(' ').filter(id => id && id !== errorId);
      if (ids.length) field.setAttribute('aria-describedby', ids.join(' '));
      else field.removeAttribute('aria-describedby');
    };
    form.addEventListener('input', event => {
      if (event.target.matches('input,select,textarea')) clearError(event.target);
      // A prepared draft is a snapshot; editing the form requires preparing it again.
      if (draft) {
        draft.hidden = true;
        submit.innerHTML = initialLabel;
        submit.classList.replace('button-secondary', 'button-primary');
      }
      if (!pending) status.textContent = '';
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (pending) return;
      status.dataset.kind = '';
      const fields = [...form.querySelectorAll('input:not([type="hidden"]),select,textarea')].filter(field => !field.readOnly);
      let firstInvalid;
      fields.forEach(field => {
        const blank = field.required && !field.value.trim();
        // An address needs a dot after the @ (joe@gmail is a typo, not an address Dale can answer).
        const value = field.value.trim(), isEmail = /^[^@\s]+@[^@\s]+\.[^@\s.]{2,}$/.test(value);
        // "Email or phone" takes either: an address, or a number with at least seven digits.
        const loose = !blank && (field.hasAttribute('data-reach') ? !(isEmail || (!value.includes('@') && value.replace(/\D/g, '').length >= 7)) : field.type === 'email' && !isEmail);
        // Each field says what it needs in the letter's own voice (its data-error), not the browser's.
        const needed = field.dataset.error || 'Please fill this in.';
        const looseReason = field.hasAttribute('data-reach') ? 'Enter an email address or a phone number.' : 'Enter a valid email address.';
        field.setCustomValidity(blank ? needed : loose ? looseReason : '');
        if (field.checkValidity()) { clearError(field); return; }
        if (!firstInvalid) firstInvalid = field;
        const reason = loose ? looseReason : needed;
        // A message that's already showing stays put instead of arriving again.
        if (document.getElementById(`${field.id}-error`)?.textContent === reason) return;
        clearError(field);
        if (blank) field.setCustomValidity(reason);
        field.setAttribute('aria-invalid', 'true');
        const error = document.createElement('span');
        error.className = 'field-error';
        error.id = `${field.id}-error`;
        error.textContent = reason;
        field.setAttribute('aria-describedby', [field.getAttribute('aria-describedby'), error.id].filter(Boolean).join(' '));
        field.insertAdjacentElement('afterend', error);
      });
      if (firstInvalid) {
        status.dataset.kind = 'error';
        status.textContent = 'Please check the highlighted fields.';
        firstInvalid.focus();
        return;
      }
      const values = Object.fromEntries(new FormData(form));
      const payload = { ...values, source: form.dataset.source || location.pathname };
      if (form.dataset.endpoint) {
        pending = true;
        // Every control is about to be disabled, so focus waits on the line that says what's happening.
        const focused = form.contains(document.activeElement);
        submit.disabled = true;
        submit.style.minWidth = `${submit.offsetWidth}px`;
        submit.innerHTML = '<span class="spinner" aria-hidden="true"></span> Sending…';
        submit.classList.add('is-sending');
        delete status.dataset.kind;
        status.textContent = 'Sending your message…';
        if (draft) draft.hidden = true;
        form.setAttribute('aria-busy', 'true');
        if (focused) {
          status.tabIndex = -1;
          status.style.outline = 'none';
          status.focus({ preventScroll: true });
        }
        const disabledStates = fields.map(field => field.disabled);
        fields.forEach(field => { field.disabled = true; });
        let sent = false;
        let failed = false;
        const controller = new AbortController();
        controllers.add(controller);
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
          const endpoint = new URL(form.dataset.endpoint, location.origin);
          const relay = endpoint.origin === relayOrigin;
          if (!relay && endpoint.origin !== location.origin) throw new Error('Contact endpoint is not allowed.');
          let request = { headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) };
          if (relay) {
            // Plain form data needs no permission check from the browser first, so there is one less thing to fail.
            const body = new FormData();
            const message = { access_key: form.dataset.key, subject: subjectFor(payload), from_name: 'Talley Digital Studio website', ...payload, interest: interests[values.interest] || values.interest };
            // Web3Forms treats "email" as the reply-to address, so a phone number travels as "phone" instead.
            if (message.email && !String(message.email).includes('@')) { message.phone = message.email; delete message.email; }
            for (const [name, value] of Object.entries(message)) body.append(name, value);
            request = { headers: { Accept: 'application/json' }, body };
          }
          const response = await fetch(endpoint, { method: 'POST', ...request, signal: controller.signal });
          const result = await response.json();
          const confirmed = relay ? result.success === true : result.ok === true;
          if (!response.ok || !confirmed) throw new Error(`Not confirmed (${response.status}): ${result.message || result.body?.message || 'no reason given'}`);
          sent = true;
          status.textContent = 'Thanks! Your message was sent. I’ll get back to you soon.';
          status.dataset.kind = 'success';
        } catch (error) {
          console.warn('Contact form:', error.name === 'AbortError' ? 'timed out' : error.message);
          failed = true;
        } finally {
          clearTimeout(timeout);
          controllers.delete(controller);
          pending = false;
          submit.disabled = false;
          submit.innerHTML = initialLabel;
          submit.classList.remove('is-sending');
          form.removeAttribute('aria-busy');
          fields.forEach((field, fieldIndex) => { field.disabled = disabledStates[fieldIndex]; });
        }
        if (sent) {
          form.reset();
          if (draft) draft.hidden = true;
          showSent(values);
        }
        if (failed) {
          showDraft(values, payload);
          status.dataset.kind = 'error';
          status.textContent = 'That didn’t go through. Your note is saved below. Send it from your email, or call 913-940-4441.';
        }
        return;
      }
      showDraft(values, payload);
      submit.textContent = 'Update email draft';
      submit.classList.replace('button-primary', 'button-secondary');
      status.textContent = 'Draft prepared. No message has been sent.';
    });
    /** Takes the form's place, so nobody has to wonder whether it went through. */
    function showSent({ name, email }) {
      const panel = document.createElement('div');
      panel.className = 'contact-sent';
      panel.innerHTML = '<span class="sent-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><h3 tabindex="-1">Message sent</h3><p data-sent-to></p><p>Need to talk sooner? Call <a href="tel:+19139404441">913-940-4441</a>.</p><button class="button button-secondary" type="button">Send another message</button>';
      panel.querySelector('[data-sent-to]').textContent = `Thanks, ${name.trim().split(/\s+/)[0]}. Your message is on its way. Dale will get back to you at ${email.trim()}.`;
      panel.querySelector('button').addEventListener('click', () => {
        panel.remove();
        form.classList.remove('is-sent');
        status.textContent = '';
        delete status.dataset.kind;
        form.querySelector('[name="name"]').focus();
      });
      form.classList.add('is-sent');
      form.append(panel);
      // Framed with the section's heading when both fit, so the heading is never left half under the header.
      const heading = form.closest('section').querySelector('h2');
      const clear = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const tall = panel.getBoundingClientRect().bottom - parseFloat(getComputedStyle(panel).paddingBottom) - heading.getBoundingClientRect().top;
      if (clear + tall <= innerHeight) heading.scrollIntoView({ block: 'start' });
      else panel.scrollIntoView({ block: 'center' });
      panel.querySelector('h3').focus({ preventScroll: true });
    }
    function showDraft(values, payload) {
      const subject = subjectFor(payload);
      const lines = [
        `Name: ${values.name}`, values.business ? `Business: ${values.business}` : undefined, `Reply to: ${values.email}`,
        values.interest ? `Project interest: ${interests[values.interest] || values.interest}` : undefined,
        values.tools ? `Current tools: ${values.tools}` : undefined, '', values.message, '', `Source: ${payload.source}`
      ].filter(line => line !== undefined);
      const body = lines.join('\n');
      if (!draft) {
        draft = document.createElement('div');
        draft.className = 'contact-draft';
        draft.setAttribute('role', 'region');
        draft.setAttribute('aria-labelledby', `email-draft-heading-${index}`);
        draft.innerHTML = `<h3 id="email-draft-heading-${index}" tabindex="-1">Review your email draft</h3><p>Open it in your email app when you’re ready to send.</p><label for="email-draft-${index}">Email draft</label><textarea id="email-draft-${index}" rows="10" readonly></textarea><div class="hero-actions"><a class="button button-primary" data-open-email>Open email app <span aria-hidden="true">↗</span></a><button class="button button-secondary" type="button" data-copy-email>Copy draft</button></div>`;
        form.append(draft);
        draft.querySelector('[data-copy-email]').addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(draft.querySelector('textarea').value);
            status.textContent = 'Draft copied. Paste it into an email to dale@talleydigitalstudio.com.';
          } catch {
            draft.querySelector('textarea').focus();
            draft.querySelector('textarea').select();
            status.textContent = 'Select and copy the draft, then paste it into your email app.';
          }
        });
      }
      draft.hidden = false;
      draft.querySelector('textarea').value = `To: ${recipient}\nSubject: ${subject}\n\n${body}`;
      draft.querySelector('[data-open-email]').href = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      draft.querySelector('h3').focus({ preventScroll: true });
      draft.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  });
  window.addEventListener('pagehide', () => controllers.forEach(controller => controller.abort()));
})();
