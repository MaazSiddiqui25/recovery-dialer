// M12 (Maaz): the phone model as people say it. OMS ProductName sometimes starts with the sales
// channel ("Mall-Infinix Smart 20 4-128"); the app shows and sends it without that part.
// Used by the caller's card, the admin customer page and the WhatsApp {model} placeholder.

export function modelName(productName: string | null | undefined): string {
  return (productName ?? '').replace(/^mall\s*-\s*/i, '').trim()
}
