export async function openHubProfile(page) {
  const profile = page.locator('.hub-profile-menu');
  await profile.locator('summary').waitFor();
  if (await profile.getAttribute('open') === null) await profile.locator('summary').click();
}

export async function selectHubLanguage(page, language) {
  const control = page.getByRole('button', { name: language, exact: true });
  const profile = page.locator('.hub-profile-menu summary');
  await control.or(profile).first().waitFor();
  if (!await control.isVisible()) await openHubProfile(page);
  await control.click();
}
