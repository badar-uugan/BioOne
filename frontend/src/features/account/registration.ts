export function registrationLink(pathname: string) {
  const service = pathname.toLowerCase().split('/')[1]
  return service === 'b1pay' || service === 'b1id' ? '/register?service=' + service : '/register'
}
