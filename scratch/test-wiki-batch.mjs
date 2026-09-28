async function check() {
  const pageids = [1115045, 19726575, 20694829, 20694995, 9894097, 20695196, 19552420, 83216811];
  const url = `https://en.wikipedia.org/w/api.php?action=query&pageids=${pageids.join('|')}&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=600&exintro=1&explaintext=1&exsentences=2&format=json&origin=*`;
  const res = await fetch(url);
  const data = await res.json();
  for (const p of Object.values(data?.query?.pages || {})) {
    console.log(p.title);
    console.log('  Image:', p.thumbnail?.source ? 'YES: ' + p.thumbnail.source.slice(0, 70) : 'NO');
    console.log('  Extract:', p.extract?.slice(0, 80));
  }
}
check();
