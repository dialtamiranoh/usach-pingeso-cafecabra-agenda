import { Link } from 'react-router-dom';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { ImageGallery } from '../components/ImageGallery';
import { ExperienceDescription } from '../components/ExperienceDescription';
import { formatPrice, type CatalogItem } from '../features/catalog/catalog-data';
import { FaArrowRightLong } from 'react-icons/fa6';

export function CourseDetailPage({ course }: { course: CatalogItem }) {
  return (
    <main id="contenido" className="container experience-page">
      <Breadcrumbs items={[{ label: 'Cursos', to: '/#cursos' }, { label: course.title }]} />
      <section className="detail-hero" aria-labelledby="detail-title">
        <ImageGallery key={course.id} images={course.images} title={course.title} />
        <div className="detail-copy">
          <p className="eyebrow">CAFÉ CABRA • ESCUELA</p>
          <h1 id="detail-title">{course.title}</h1>
          <p>{course.description.split('\n')[0]}</p>
          <p>{course.type === 'Curso' ? 'Profesor' : 'Anfitrión'}: {course.instructors.join(', ') || 'Por confirmar'}</p>
          <p><strong>Valor: {course.requiresPayment ? formatPrice(course.price) : 'Entrada liberada'}</strong></p>
          <p className="location-line"><span aria-hidden="true">⌖</span>{course.location}</p>
          <span className="availability-badge">{course.status !== 'ABIERTO' ? 'Próximamente • Horario por confirmar' : 'Consulta las fechas y cupos disponibles'}</span>
        </div>
      </section>
      <section className="panel reserve-callout" aria-labelledby="reserve-title">
        <div><h2 id="reserve-title">Reserva tu experiencia</h2><p className="muted">{course.dateMode === 'CONJUNTAS' ? 'La inscripción incluye todas las jornadas del curso.' : 'Consulta las fechas disponibles y elige cuándo participar.'}</p></div>
        {course.status === 'ABIERTO' ? <Link className="button button-dark" to={`/cursos/${course.id}/agenda`}>Ver disponibilidad <FaArrowRightLong aria-hidden="true" /></Link> : <p>Pronto confirmaremos los horarios para inscribirte.</p>}
      </section>
      <section className="learning-section" aria-labelledby="learning-title">
        <h2 id="learning-title">¿Qué aprenderás?</h2>
        <div className="panel"><p className="eyebrow">CONTENIDOS DE LA EXPERIENCIA</p><ul className="topic-list">{course.topics.map(topic => <li key={topic}><span aria-hidden="true">✓</span>{topic}</li>)}</ul></div>
      </section>
      <section className="panel course-information" aria-labelledby="experience-information-title">
        <div className="experience-story">
          <p className="eyebrow">DESCUBRE LA EXPERIENCIA</p>
          <h2 id="experience-information-title">Sobre esta experiencia</h2>
          <ExperienceDescription text={course.description} />
        </div>
        <aside className="experience-includes" aria-labelledby="experience-includes-title">
          <span className="experience-includes-icon" aria-hidden="true">✓</span>
          <h2 id="experience-includes-title">Tu experiencia incluye</h2>
          {course.includes ? <ul>{course.includes.split(/[;\n]+/).map(item => item.trim()).filter(Boolean).map((item, index) => <li key={index}>{item.replace(/^[•✓✔✅]\s*/, '')}</li>)}</ul> : <p>Por confirmar</p>}
          {course.certificate && <p className="experience-certificate">Certificado de participación</p>}
        </aside>
      </section>
    </main>
  );
}
