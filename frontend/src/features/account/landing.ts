/** Where this account lands: the page it came from, else the product it came from, else the BioOne home page. */
export function landingFor(services: string[], next: string | null, from: string | null): string {
  if (next) {
    const product = next.split('/')[1]
    if (product !== 'b1pay' && product !== 'b1attend') return next
    // A product page needs the membership: otherwise the account page, where it can be added.
    if (services.includes(product)) return next
    return '/profile'
  }
  if (from === 'b1pass' || from === 'b1care') return `/${from}/dashboard`
  if ((from === 'b1pay' || from === 'b1attend') && services.includes(from)) return `/${from}/dashboard`
  return '/'
}
