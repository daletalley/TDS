// Open native disclosures the same way a person reaches secondary controls.
async function reveal(locator) {
  const ancestors = locator.locator('xpath=ancestor::details');
  for (let index = 0; index < await ancestors.count(); index += 1) {
    const disclosure = ancestors.nth(index);
    if (!(await disclosure.evaluate(element => element.open))) {
      await disclosure.locator(':scope > summary').click();
    }
  }
}
module.exports = { reveal };
