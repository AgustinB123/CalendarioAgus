export interface ProfilePhotos {
  /** Avatar principal, p. ej. `/images/profile/avatar.jpg`. */
  avatar: string | null
  /** Foto destacada del modo admin. Si falta, se usa `avatar`. */
  admin: string | null
  /** Fotos rotativas, reservadas para más adelante. */
  rotating: string[]
}

/** Mientras un valor sea `null` se muestran las iniciales. */
export const profilePhotos: ProfilePhotos = {
  // Recorte cuadrado de `agustin.jpeg`, centrado en la cara.
  avatar: '/images/profile/avatar.jpg',
  admin: '/images/profile/avatar.jpg',
  rotating: [],
}
