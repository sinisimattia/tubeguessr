import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { validationMessage } from '../../common/i18n';

/**
 * What a caller supplies to import a playlist: the link they pasted, or a bare
 * playlist ID. Whether it actually names a YouTube playlist is core's
 * `parsePlaylistLink`, applied by the service; only the shape is checked here.
 */
export class CreatePlaylistImportDto {
  /** A YouTube playlist link or bare playlist ID. */
  @IsString({ message: validationMessage('validation.IS_STRING') })
  @IsNotEmpty({ message: validationMessage('validation.IS_NOT_EMPTY') })
  @MaxLength(2048, { message: validationMessage('validation.MAX_LENGTH') })
  readonly playlistLink!: string;
}
