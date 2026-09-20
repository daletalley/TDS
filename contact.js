/* Default: local email draft. Optional receiving endpoint contract is documented in README.md. */
(() => {
  const recipient = 'dale@talleydigitalstudio.com';
  const interests = { website: 'Website', automation: 'Business automation', software: 'Custom software', support: 'Existing project support', unsure: 'Help defining a project' };
  const controllers = new Set();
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
        clearError(field);
        if (field.required && !field.value.trim()) field.setCustomValidity('Please complete this field.');
        else field.setCustomValidity('');
        if (field.checkValidity()) return;
        if (!firstInvalid) firstInvalid = field;
        field.setAttribute('aria-invalid', 'true');
        const error = document.createElement('span');
        error.className = 'field-error';
        error.id = `${field.id}-error`;
        error.textContent = field.type === 'email' && field.value ? 'Enter a valid email address.' : 'Please complete this field.';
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
        submit.disabled = true;
        submit.style.minWidth = `${submit.offsetWidth}px`;
        submit.textContent = 'Sending…';
        form.setAttribute('aria-busy', 'true');
        const disabledStates = fields.map(field => field.disabled);
        fields.forEach(field => { field.disabled = true; });
        const controller = new AbortController();
        controllers.add(controller);
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
          const endpoint = new URL(form.dataset.endpoint, location.origin);
          if (endpoint.origin !== location.origin) throw new Error('Contact endpoint must be same-origin.');
          const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal });
          const result = await response.json();
          if (!response.ok || result.ok !== true) throw new Error('Receiving service did not confirm success.');
          status.textContent = 'Your inquiry was received. Thank you for getting in touch.';
          status.dataset.kind = 'success';
        } catch {
          status.dataset.kind = 'error';
          status.textContent = `Your inquiry could not be confirmed. Your details are still here. Please try again or email ${recipient} directly.`;
        } finally {
          clearTimeout(timeout);
          controllers.delete(controller);
          pending = false;
          submit.disabled = false;
          submit.innerHTML = initialLabel;
          form.removeAttribute('aria-busy');
          fields.forEach((field, fieldIndex) => { field.disabled = disabledStates[fieldIndex]; });
        }
        return;
      }
      const subject = payload.source === '/automate' ? 'Automation workflow inquiry' : 'Project inquiry — Talley Digital Studio';
      const lines = [
        `Name: ${values.name}`, values.business && `Business: ${values.business}`, `Email: ${values.email}`,
        values.interest && `Project interest: ${interests[values.interest] || values.interest}`,
        values.tools && `Current tools: ${values.tools}`, '', values.message, '', `Source: ${payload.source}`
      ].filter(line => line !== undefined && line !== false);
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
      submit.textContent = 'Update email draft';
      submit.classList.replace('button-primary', 'button-secondary');
      status.textContent = 'Draft prepared. No message has been sent.';
      draft.querySelector('h3').focus({ preventScroll: true });
      draft.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  });
  window.addEventListener('pagehide', () => controllers.forEach(controller => controller.abort()));
})();
