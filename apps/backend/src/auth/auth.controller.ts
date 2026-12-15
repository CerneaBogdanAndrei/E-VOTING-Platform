import { Body, Controller, Post } from '@nestjs/common'
import { Sensitive } from '../common/throttle.js'
import { AuthService } from './auth.service.js'

/** Autentificarea aplicației: semnează cu cheia de credential o provocare de la server. */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('challenge')
  @Sensitive()
  challenge(@Body() body: unknown) {
    return this.auth.challenge(body)
  }

  @Post('verify')
  @Sensitive()
  verify(@Body() body: unknown) {
    return this.auth.verify(body)
  }
}
