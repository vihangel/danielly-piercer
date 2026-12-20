const galleries = {
  mamilo: { title: 'Piercing no mamilo', count: 13 },
  vulva: { title: 'Piercing na vulva', count: 1 },
};

const dialog = document.querySelector('#intimate-gallery');
const warning = dialog.querySelector('[data-warning]');
const viewer = dialog.querySelector('[data-viewer]');
const photo = viewer.querySelector('img');
const count = viewer.querySelector('figcaption');
const previous = viewer.querySelector('[data-prev]');
const next = viewer.querySelector('[data-next]');
const reveal = warning.querySelector('[data-reveal]');
let gallery;
let index = 0;

function showPhoto() {
  const { title, count: total } = galleries[gallery];
  photo.alt = `${title}, trabalho da Danielly Piercer, foto ${index + 1}`;
  count.textContent = `Foto ${index + 1} de ${total}`;
  previous.hidden = next.hidden = total === 1;
  photo.src = new URL(`../assets/catalogo-corpo/${gallery}-${index + 1}.webp`, document.baseURI).href;
}

document.querySelectorAll('[data-gallery]').forEach((trigger) => {
  trigger.addEventListener('click', () => {
    gallery = trigger.dataset.gallery;
    index = 0;
    dialog.querySelector('h2').textContent = galleries[gallery].title;
    dialog.showModal();
  });
});

reveal.addEventListener('click', () => {
  warning.hidden = true;
  viewer.hidden = false;
  showPhoto();
  dialog.querySelector('[data-close]').focus();
});

function move(step) {
  if (viewer.hidden) return;
  const total = galleries[gallery].count;
  index = (index + step + total) % total;
  showPhoto();
}

previous.addEventListener('click', () => move(-1));
next.addEventListener('click', () => move(1));
dialog.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') move(-1);
  if (event.key === 'ArrowRight') move(1);
});
dialog.addEventListener('close', () => {
  photo.removeAttribute('src');
  viewer.hidden = true;
  warning.hidden = false;
});
