import {
  Body,
  DefaultValuePipe,
  Delete,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseBoolPipe,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiOkResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiQuery,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiErrorResponseDto } from '../common/dto/api-error-response.dto';
import { ResumeSlugParamsDto } from '../resume/resume.dto';
import { CareerDataGuard } from './career-data.guard';
import { CareerDataService } from './career-data.service';
import {
  CareerCurationDto,
  CareerCurationResultDto,
  CareerDataSnapshotDto,
  CareerDeleteResultDto,
  CareerDataUpsertDto,
  CareerDetailResultDto,
  CareerPublishResultDto,
  ManagedResumeDto,
  ResumeCompositionDto,
  ResumeCompositionParamsDto,
  ResumeCompositionSaveDto,
  ResumeDetailSaveDto,
  ResumeSaveResultDto,
  ResumeTemplateDto,
  ResumeTemplateParamsDto,
  ResumeTemplateSaveDto,
  ResumeVersionSaveDto,
  ResumeVisibilityDto,
  RevisionDto,
} from './career-data.dto';

@ApiTags('Career management')
@ApiBearerAuth()
@UseGuards(CareerDataGuard)
@ApiUnauthorizedResponse({
  description: '관리 Bearer 인증 실패',
  type: ApiErrorResponseDto,
})
@ApiServiceUnavailableResponse({
  description: '관리 키 미설정',
  type: ApiErrorResponseDto,
})
@ApiBadRequestResponse({
  description: '관리 입력 또는 JSON 구조 오류',
  type: ApiErrorResponseDto,
})
@ApiConflictResponse({
  description: 'revision, 현재 버전 또는 공개 조건 충돌',
  type: ApiErrorResponseDto,
})
@ApiInternalServerErrorResponse({
  description: '원본 저장 또는 조회 실패',
  type: ApiErrorResponseDto,
})
@ApiNotFoundResponse({
  description: '대상 원본 없음',
  type: ApiErrorResponseDto,
})
@Controller('career-data')
export class CareerDataController {
  constructor(private readonly service: CareerDataService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '내부 경력 원본 6개 테이블 조회 (snake_case)' })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: CareerDataSnapshotDto,
  })
  @ApiQuery({
    name: 'includeDeleted',
    required: false,
    type: Boolean,
    description: '삭제 원본·관계 포함 (기본 false)',
  })
  getData(
    // 전역 ValidationPipe의 Boolean 강제 변환 전에 ParseBoolPipe가 원문을 검사한다.
    @Query('includeDeleted', new DefaultValuePipe(false), ParseBoolPipe)
    includeDeleted: unknown,
  ): Promise<CareerDataSnapshotDto> {
    return this.service.getData(includeDeleted === true);
  }
  @Put()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '경력 원본과 불렛 관계 원자적 upsert' })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: CareerDataSnapshotDto,
  })
  upsert(@Body() body: CareerDataUpsertDto): Promise<CareerDataSnapshotDto> {
    return this.service.upsertData(body);
  }
  @Patch('curation')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary:
      '불렛·사실 분류 메타데이터와 불렛 제목·짧은 문장·번역 원자적 CAS 변경',
    description:
      '내용 revision·status·updated_at·사실 연결과 공개 출력은 바꾸지 않는다. 하나라도 curation_revision 불일치·삭제 원본·제약 위반이면 전체를 되돌린다.',
  })
  @ApiOkResponse({
    description: '갱신된 행의 curation_revision과 curated_at',
    type: CareerCurationResultDto,
  })
  curate(@Body() body: CareerCurationDto): Promise<CareerCurationResultDto> {
    return this.service.curateData(body);
  }
  @Delete(':kind/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '경력 원본과 관련 후보 관계 논리삭제' })
  @ApiParam({ name: 'kind', enum: ['experience', 'fact', 'bullet', 'keyword'] })
  @ApiOkResponse({
    description: '논리삭제 결과 (반복 요청은 기존 삭제 결과)',
    type: CareerDeleteResultDto,
  })
  remove(
    @Param(
      'kind',
      new ParseEnumPipe({
        experience: 'experience',
        fact: 'fact',
        bullet: 'bullet',
        keyword: 'keyword',
      }),
    )
    kind: 'experience' | 'fact' | 'bullet' | 'keyword',
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RevisionDto,
  ): Promise<CareerDeleteResultDto> {
    return this.service.deleteCareer(kind, id, body.expectedRevision);
  }
  @Post('facts/:id/publish')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '현재 공개·확인된 사실을 독립 RAG 원문으로 등록' })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: CareerPublishResultDto,
  })
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RevisionDto,
  ): Promise<CareerPublishResultDto> {
    return this.service.publishFact(id, body.expectedRevision);
  }
}

@ApiTags('Career management')
@ApiBearerAuth()
@UseGuards(CareerDataGuard)
@ApiUnauthorizedResponse({
  description: '관리 Bearer 인증 실패',
  type: ApiErrorResponseDto,
})
@ApiServiceUnavailableResponse({
  description: '관리 키 미설정',
  type: ApiErrorResponseDto,
})
@ApiBadRequestResponse({
  description: '관리 입력 또는 JSON 구조 오류',
  type: ApiErrorResponseDto,
})
@ApiConflictResponse({
  description: 'revision, 현재 버전 또는 공개 조건 충돌',
  type: ApiErrorResponseDto,
})
@ApiInternalServerErrorResponse({
  description: '문서 저장 또는 조회 실패',
  type: ApiErrorResponseDto,
})
@ApiNotFoundResponse({
  description: '대상 문서 없음',
  type: ApiErrorResponseDto,
})
@Controller('resume-management')
export class ResumeManagementController {
  constructor(private readonly service: CareerDataService) {}
  @Get('resumes')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '내부 문서 목록과 현재 revision 조회' })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: [ManagedResumeDto],
  })
  @ApiQuery({
    name: 'includeDeleted',
    required: false,
    type: Boolean,
    description: '삭제 문서 포함 (기본 false)',
  })
  list(
    @Query('includeDeleted', new DefaultValuePipe(false), ParseBoolPipe)
    includeDeleted: unknown,
  ): Promise<ManagedResumeDto[]> {
    return this.service.listResumes(includeDeleted === true);
  }
  @Post('versions')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '불변 완성 버전과 현재 포인터를 함께 저장' })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: ResumeSaveResultDto,
  })
  save(@Body() body: ResumeVersionSaveDto): Promise<ResumeSaveResultDto> {
    return this.service.saveVersion(body);
  }
  @Delete('resumes/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '문서·소유 버전·의존성과 파생 원문 논리삭제' })
  @ApiOkResponse({ description: '논리삭제 결과', type: CareerDeleteResultDto })
  removeResume(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RevisionDto,
  ): Promise<CareerDeleteResultDto> {
    return this.service.deleteResume(id, body.expectedRevision);
  }
  @Delete('versions/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: '불변 버전 논리삭제 (expectedRevision은 소유 문서 기준)',
  })
  @ApiOkResponse({
    description: '논리삭제 결과. 현재 버전이면 포인터 해제',
    type: CareerDeleteResultDto,
  })
  removeVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RevisionDto,
  ): Promise<CareerDeleteResultDto> {
    return this.service.deleteVersion(id, body.expectedRevision);
  }
  @Delete('details/:slug')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '상세와 의존성·파생 원문 논리삭제' })
  @ApiOkResponse({
    description: '논리삭제 결과 (id는 slug)',
    type: CareerDeleteResultDto,
  })
  removeDetail(
    @Param() params: ResumeSlugParamsDto,
    @Body() body: RevisionDto,
  ): Promise<CareerDeleteResultDto> {
    return this.service.deleteDetail(params.slug, body.expectedRevision);
  }
  @Patch('resumes/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '문서 공개 범위 CAS 변경' })
  @ApiOkResponse({ description: '관리 요청 처리 성공', type: ManagedResumeDto })
  visibility(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ResumeVisibilityDto,
  ): Promise<ManagedResumeDto> {
    return this.service.setVisibility(id, body);
  }
  @Get('compositions')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '불렛 id로 조합한 이력서 목록 조회' })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: [ResumeCompositionDto],
  })
  compositions(): Promise<ResumeCompositionDto[]> {
    return this.service.listCompositions();
  }
  @Put('compositions/:key')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: '이력서 조합(회사별 불렛 id 순서) CAS upsert',
    description:
      '새 조합은 expectedRevision 0으로 만든다. 같은 키·언어의 공개 문서와 공통 정보가 있으면 공개 조회가 이 조합과 현재 불렛 문장으로 본문을 만든다.',
  })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: ResumeCompositionDto,
  })
  composition(
    @Param() params: ResumeCompositionParamsDto,
    @Body() body: ResumeCompositionSaveDto,
  ): Promise<ResumeCompositionDto> {
    return this.service.saveComposition(params.key, body);
  }
  @Get('templates')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '모든 이력서가 같이 쓰는 공통 정보 조회' })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: [ResumeTemplateDto],
  })
  templates(): Promise<ResumeTemplateDto[]> {
    return this.service.listTemplates();
  }
  @Put('templates/:locale')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '언어별 공통 정보 CAS upsert' })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: ResumeTemplateDto,
  })
  template(
    @Param() params: ResumeTemplateParamsDto,
    @Body() body: ResumeTemplateSaveDto,
  ): Promise<ResumeTemplateDto> {
    return this.service.saveTemplate(params.locale, body);
  }
  @Put('details/:slug')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: '상세 본문·의존성·검색 원문 원자적 upsert' })
  @ApiOkResponse({
    description: '관리 요청 처리 성공',
    type: CareerDetailResultDto,
  })
  detail(
    @Param() params: ResumeSlugParamsDto,
    @Body() body: ResumeDetailSaveDto,
  ): Promise<CareerDetailResultDto> {
    return this.service.saveDetail(params.slug, body);
  }
}
