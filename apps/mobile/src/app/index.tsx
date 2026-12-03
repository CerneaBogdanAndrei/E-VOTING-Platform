import { Redirect } from 'expo-router'
import { Loading } from '../components/ui'
import { useProfile } from '../lib/profile'

/** Pornirea: fără profil, întâi bun venit și buletinul; cu profil, direct la scrutine. */
export default function Start() {
  const { identity, loaded } = useProfile()
  if (!loaded) return <Loading />
  return <Redirect href={identity ? '/scrutine' : '/bun-venit'} />
}
