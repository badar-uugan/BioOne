export function registrationLink(pathname: string) {
  const service = pathname.toLowerCase().split('/')[1]
  return service === 'b1pay' || service === 'b1attend' ? '/register?service=' + service : '/register'
}
