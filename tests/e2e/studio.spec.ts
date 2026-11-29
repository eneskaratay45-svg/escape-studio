import { expect, test, type Page } from '@playwright/test';

// A reproducible mono PCM fixture, synthesized in memory to avoid storing user media.
function musicFile() {
  const rate = 16000;
  const frames = rate * 3;
  const wav = Buffer.alloc(44 + frames * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const envelope = Math.exp(-6 * (t % 0.5));
    wav.writeInt16LE(Math.round(7500 * envelope * Math.sin(2 * Math.PI * 440 * t)), 44 + 2 * i);
  }
  return { name: 'stüdyo-test.wav', mimeType: 'audio/wav', buffer: wav };
}

async function uploadMusic(page: Page) {
  const music = musicFile();
  await page.locator('input[type=file][accept*="audio"], input[type=file][accept*=".mp3"]').first().setInputFiles(music);
  await expect(page.getByText(music.name, { exact: true }).first()).toBeVisible();
}
test('tema seçimi ve sayfalama', async ({page}) => {
  await page.goto('/');
  const original = page.getByRole('button', { name: 'Original Dark', exact: true });
  await expect(original).toHaveAttribute('aria-pressed','true');
  const gold = page.getByRole('button', {name:'Liquid Gold', exact:true});
  await gold.click();
  await expect(gold).toHaveAttribute('aria-pressed','true');
  await expect(original).toHaveAttribute('aria-pressed','false');
  await page.getByRole('button',{name:'Sonraki temalar'}).click();
  await page.getByRole('button',{name:'Ice Galaxy',exact:true}).click();
  await expect(page.getByRole('button',{name:'Ice Galaxy',exact:true})).toHaveAttribute('aria-pressed','true');
});
test('dar ekranda çalışma alanı ve zaman çizelgesi', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await expect(page.getByRole('heading',{name:'Zaman çizelgesi'})).toBeVisible();
  const range = page.getByRole('slider',{name:'Zaman çizelgesinde konum'});
  await range.scrollIntoViewIfNeeded();
  await range.focus();
  await range.press('End');
  await expect.poll(()=>range.inputValue().then(Number)).toBeGreaterThan(1);
  const fits = await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1);
  expect(fits).toBe(true);
});


test('müzikten çift kanallı dikey MP4 indirme', async ({page}) => {
  test.setTimeout(360000);
  await page.goto('/');
  if (process.env.STUDIO_TEST_MP3) {
    await page.locator('input[type=file][accept*=".mp3"]').setInputFiles(process.env.STUDIO_TEST_MP3)
  } else {
    await uploadMusic(page)
    await page.getByLabel('Hedef süre').selectOption('15')
  }
  const render = page.getByRole('button',{name:'Video oluştur'})
  await expect(render).toBeEnabled()
  await render.click()
  const downloadButton = page.getByRole('button',{name:'MP4 indir'})
  await expect(downloadButton).toBeVisible({timeout:300000})
  const download = page.waitForEvent('download')
  await downloadButton.click()
  const mp4 = await download
  expect(await mp4.failure()).toBeNull()
  if (process.env.STUDIO_TEST_OUTPUT) await mp4.saveAs(process.env.STUDIO_TEST_OUTPUT)
  await page.getByRole('button',{name:'Videoyu izle'}).click()
  await expect.poll(()=>page.locator('video').evaluate(v=>v instanceof HTMLVideoElement?[v.videoWidth,v.videoHeight]:[])).toEqual([1080,1920])
})

test('oynatma, yeniden başlatma, iptal ve kayıt', async ({page}) => {
  await page.goto('/')
  await uploadMusic(page)
  await page.getByTitle('Oynat',{exact:true}).click()
  await expect(page.getByTitle('Duraklat')).toBeVisible()
  await page.getByTitle('Başa al').click()
  await page.getByRole('button',{name:'Video oluştur'}).click()
  await page.getByRole('button',{name:'İptal et'}).click()
  await expect(page.getByText('Render iptal edildi.')).toBeVisible()
  await page.getByRole('button',{name:'Projeyi kaydet'}).click()
  await page.getByLabel('Proje adı').fill('Kayıt testi')
  await page.getByRole('button',{name:'Bu cihaza kaydet'}).click()
  await page.getByRole('button',{name:'Projelerim'}).click()
  await page.getByRole('button',{name:/Kayıt testi/,exact:false}).first().click()
  await expect(page.getByText('Proje açıldı.')).toBeVisible()
})
