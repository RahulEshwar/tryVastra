/** Save an image from the API under a readable name, e.g. "tryvastra-front.jpg". */
export async function downloadImage(url: string, name: string): Promise<void> {
  // Browsers ignore <a download> across origins (the API is one), so fetch the bytes first.
  const blob = await (await fetch(url)).blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = `tryvastra-${name.toLowerCase().replace(/\s+/g, "-")}.jpg`;
  a.click();
  URL.revokeObjectURL(href);
}
