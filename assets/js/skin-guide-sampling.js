document.querySelector('#sample-day').addEventListener('change', event => {
  const all = event.target.value === 'all';
  document.querySelector('#sample-count').textContent = all ? '36' : '12';
  document.querySelector('#sample-description').textContent = all ? '，6 只犬，每只每天 2 张' : '，当天 6 只犬，每只 2 张';
});
