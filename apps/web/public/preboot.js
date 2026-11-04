// Until main.tsx takes the splash down: says so when loading is stuck or has failed.
(function () {
  var text = document.getElementById('preboot-text');
  var help = document.getElementById('preboot-help');
  function stuck(message) {
    if (!document.getElementById('preboot')) return;
    text.textContent = message;
    help.hidden = false;
  }
  setTimeout(function () {
    stuck('This is taking longer than it should. It may still get there.');
  }, 20000);
  // In the capture phase, as a script that fails to load doesn't bubble.
  window.addEventListener(
    'error',
    function () {
      stuck('Part of Pepol OS failed to load.');
    },
    true,
  );
  window.addEventListener('unhandledrejection', function () {
    stuck('Part of Pepol OS failed to load.');
  });
})();
