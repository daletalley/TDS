(() => {
  'use strict';

  const root = document.getElementById('workflow-demo');
  if (!root) return;

  const samples = {
    consultation: {
      inquiry: "Hi, I'm Morgan. I'm looking for help with a website for my small business. Could we arrange a time to talk?",
      category: 'New project inquiry',
      acknowledgment: 'Thanks for getting in touch. Your project inquiry has been received. A member of the team will review it and follow up to discuss the next step.',
      action: 'Review the request and arrange a conversation.',
    },
    appointment: {
      inquiry: "Hello, I'm Riley. I would like to arrange a consultation for next Thursday afternoon. Do you have any availability?",
      category: 'Appointment request',
      acknowledgment: 'Thanks for your appointment request. The team will check availability and follow up. Your appointment is not confirmed yet.',
      action: 'Check availability and reply with suitable times.',
    },
    order: {
      inquiry: "Hi, I'm Alex. Could you check the status of my sample order DEMO-1042? I would appreciate an update when you have a moment.",
      category: 'Order question',
      acknowledgment: 'Thanks for your message. Your order question has been received. A member of the team will review the details and follow up with an update.',
      action: 'Review the order details and provide a status update.',
    },
  };

  const form = document.getElementById('example-form');
  const scenario = document.getElementById('demo-scenario');
  const inquiry = document.getElementById('demo-inquiry');
  const runButton = document.getElementById('demo-run');
  const cancelButton = document.getElementById('demo-reset');
  const error = document.getElementById('demo-inquiry-error');
  const status = document.getElementById('demo-status');
  const stateLabel = document.getElementById('demo-state');
  const steps = Array.from(root.querySelectorAll('.activity-step'));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const timers = new Set();
  let state = 'idle';
  let controller = null;
  let activeResults = null;

  // All results are local, deterministic templates. No input is persisted or sent.
  function cancelTimers() {
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
  }

  function later(callback, delay) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      callback();
    }, delay);
    timers.add(timer);
  }

  function setState(next) {
    state = next;
    root.dataset.state = next;
    const running = next === 'running';
    runButton.disabled = running;
    const returnFocus = !running && document.activeElement === cancelButton;
    cancelButton.hidden = !running;
    cancelButton.disabled = !running;
    scenario.disabled = running;
    inquiry.disabled = running;
    runButton.textContent = running ? 'Running example…' : next === 'completed' ? 'Run again →' : 'Run example →';
    stateLabel.textContent = running ? 'Running example' : next === 'completed' ? 'Example complete' : 'Ready to run';
    if (returnFocus) runButton.focus({ preventScroll: true });
  }

  function clearError() {
    error.hidden = true;
    error.textContent = '';
    inquiry.removeAttribute('aria-invalid');
  }

  function reset({ restoreSample = true, announce = true } = {}) {
    cancelTimers();
    activeResults = null;
    setState('idle');
    clearError();
    if (restoreSample) inquiry.value = samples[scenario.value].inquiry;
    steps.forEach((step, index) => {
      step.dataset.state = 'pending';
      step.querySelector('.activity-number').textContent = String(index + 1);
      step.querySelector('.activity-status').textContent = 'Waiting';
      const result = step.querySelector('.activity-result');
      result.textContent = '';
      result.hidden = true;
    });
    if (announce) status.textContent = 'Example reset. Edit the sample inquiry, then run again.';
  }

  function completeStep(index, text) {
    const step = steps[index];
    step.dataset.state = 'done';
    step.querySelector('.activity-number').textContent = '✓';
    step.querySelector('.activity-status').textContent = 'Simulated';
    const result = step.querySelector('.activity-result');
    result.textContent = text;
    result.hidden = false;
  }

  function beginStep(index) {
    steps[index].dataset.state = 'running';
    steps[index].querySelector('.activity-status').textContent = 'In progress';
  }

  function finish() {
    cancelTimers();
    if (!activeResults) return;
    activeResults.forEach((result, index) => completeStep(index, result));
    setState('completed');
    status.textContent = 'Example complete. The inquiry, acknowledgment, owner notification, and reminder are shown above. Nothing was sent or scheduled.';
  }

  function run(event) {
    event.preventDefault();
    if (state === 'running') return;
    clearError();
    const message = inquiry.value.trim();
    if (!message) {
      error.textContent = 'Add a fictional inquiry before running the example.';
      error.hidden = false;
      inquiry.setAttribute('aria-invalid', 'true');
      inquiry.focus();
      return;
    }

    const sample = samples[scenario.value];
    reset({ restoreSample: false, announce: false });
    activeResults = [
      `${sample.category} · Sample record DEMO-001. Message: “${message}”`,
      `Sample reply: “${sample.acknowledgment}”`,
      `Sample owner notification: ${sample.category} received. ${sample.action} The inquiry message is attached to the sample record.`,
      'Sample reminder: 1 business day later, notify the owner if the inquiry is still unanswered. The timing and condition would be configured for your process.',
    ];
    setState('running');
    status.textContent = 'Running the local example. No real messages will be sent.';
    if (reducedMotion.matches) {
      finish();
      return;
    }

    beginStep(0);
    [0, 1, 2].forEach((index) => {
      later(() => {
        if (state !== 'running') return;
        completeStep(index, activeResults[index]);
        beginStep(index + 1);
      }, (index + 1) * 650);
    });
    later(finish, 2600);
  }

  function connect() {
    if (controller) return;
    runButton.disabled = state === 'running';
    cancelButton.hidden = state !== 'running';
    cancelButton.disabled = state !== 'running';
    controller = new AbortController();
    const options = { signal: controller.signal };
    form.addEventListener('submit', run, options);
    cancelButton.addEventListener('click', () => {
      if (state !== 'running') return;
      reset({ restoreSample: false, announce: false });
      status.textContent = 'Example canceled. Your inquiry is kept. Run it again whenever you’re ready.';
      runButton.focus({ preventScroll: true });
    }, options);
    scenario.addEventListener('change', () => {
      reset({ announce: false });
      status.textContent = 'Sample changed. Edit the inquiry or run the example.';
    }, options);
    inquiry.addEventListener('input', () => {
      clearError();
      if (state === 'completed') {
        reset({ restoreSample: false, announce: false });
        status.textContent = 'Inquiry edited. Run the example to see the updated result.';
      }
    }, options);
    reducedMotion.addEventListener('change', () => {
      if (reducedMotion.matches && state === 'running') finish();
    }, options);
  }

  window.addEventListener('pagehide', () => {
    cancelTimers();
    if (state === 'running') {
      reset({ restoreSample: false, announce: false });
      status.textContent = 'Example stopped when you left the page. Run it again whenever you are ready.';
    }
    controller?.abort();
    controller = null;
  });
  window.addEventListener('pageshow', connect);
  connect();
})();
