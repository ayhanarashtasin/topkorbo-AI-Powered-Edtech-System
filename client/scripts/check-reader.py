"""Reader browser regression check. Run against `npm run dev` (no real account/API writes)."""
import argparse
import json
from pathlib import Path
from tempfile import gettempdir
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect


def sample_pdf():
    stream = b'BT /F1 18 Tf 50 700 Td (Select this sentence to highlight it smoothly.) Tj 0 -40 Td (A second line for fast eraser checks.) Tj ET'
    objects = [b'<< /Type /Catalog /Pages 2 0 R >>', b'<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>',
               b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
               b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
               b'<< /Length ' + str(len(stream)).encode() + b' >>\nstream\n' + stream + b'\nendstream',
               b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>']
    content = b'%PDF-1.4\n'
    offsets = [0]
    for index, obj in enumerate(objects, 1):
        offsets.append(len(content))
        content += f'{index} 0 obj\n'.encode() + obj + b'\nendobj\n'
    xref = len(content)
    content += f'xref\n0 {len(objects) + 1}\n0000000000 65535 f \n'.encode()
    content += b''.join(f'{offset:010} 00000 n \n'.encode() for offset in offsets[1:])
    return content + f'trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF'.encode()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--url', default='http://localhost:5173')
    parser.add_argument('--inspect', action='store_true')
    args = parser.parse_args()
    annotations = {}
    highlights = {}
    writes = []
    errors = []
    counter = 0
    book_id = '111111111111111111111111'
    chapter_id = '222222222222222222222222'
    chapter = {'_id': chapter_id, 'title': 'Reader interaction check', 'fileUrl': f'{args.url}/reader-check.pdf', 'pageCount': 2}
    book = {'_id': book_id, 'title': 'Reader checks', 'subject': 'Physics', 'chapters': [chapter]}

    def api(route):
        nonlocal counter
        req = route.request
        parsed = urlparse(req.url)
        path = parsed.path.split('/api')[-1]
        body = req.post_data_json if req.post_data else {}
        data = {}
        if req.method == 'OPTIONS':
            route.fulfill(status=204, headers={'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*'})
            return
        if req.method not in ('GET', 'OPTIONS'):
            writes.append((req.method, path, body))
        if path == '/auth/me':
            data = {'_id': 'reader-check', 'name': 'Reader check', 'email': 'reader@example.test', 'role': 'student', 'plan': 'pro_plus'}
        elif path == f'/books/{book_id}/chapters/{chapter_id}':
            data = {'chapter': chapter}
        elif path == f'/books/{book_id}':
            data = book
        elif '/knowledge' in path:
            data = {'status': 'completed', 'tree': None}
        elif path == '/books/annotations':
            page_number = int(parse_qs(parsed.query).get('page', ['1'])[0])
            data = {'annotations': [a for a in annotations.values() if a['pageNumber'] == page_number]}
        elif path == '/books/annotations/sync':
            for item in body['deletes']:
                annotations.pop(item['clientId'], None)
            assert len(body['upserts']) <= 100 and len(body['deletes']) <= 100
            assert sum(len(item['points']) for item in body['upserts']) <= 50000
            saved = []
            for item in body['upserts']:
                assert 1 <= len(item['points']) <= 6000
                counter += 1
                annotation = {**item, '_id': str(counter), 'pageNumber': body['pageNumber']}
                annotations[item['clientId']] = annotation
                saved.append(annotation)
            data = {'annotations': saved}
        elif path == '/books/reading-state':
            data = {'lastPage': 1, 'bookmarks': []}
        elif path == '/highlights' and req.method == 'GET':
            data = {'highlights': list(highlights.values())}
        elif path == '/highlights' and req.method == 'POST':
            counter += 1
            data = {**body, '_id': f'h{counter}'}
            highlights[data['_id']] = data
        elif path.startswith('/highlights/'):
            key = path.rsplit('/', 1)[-1]
            assert key in highlights, f'Invalid highlight ID: {key}'
            if req.method == 'DELETE':
                highlights.pop(key)
            else:
                highlights[key].update(body)
                data = highlights[key]
        route.fulfill(json={'success': True, 'data': data}, headers={'Access-Control-Allow-Origin': '*'})

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(viewport={'width': 1440, 'height': 1100}, device_scale_factor=2, has_touch=True)
        context.add_init_script("localStorage.setItem('topkorbo_token','reader-test'); localStorage.setItem('topkorbo_plan','pro_plus'); localStorage.setItem('topkorbo_language','en');")
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.route('**/api/**', api)
        page.route('**/reader-check.pdf', lambda route: route.fulfill(body=sample_pdf(), content_type='application/pdf'))
        page.goto(f'{args.url}/reading-books/{book_id}/{chapter_id}?page=1')
        page.wait_for_load_state('networkidle')
        page.locator('.react-pdf__Page__textContent').wait_for()
        page.screenshot(path=str(Path(gettempdir()) / 'reader-check.png'), full_page=True)
        if args.inspect:
            print(json.dumps({'buttons': page.get_by_role('button').all_text_contents(), 'text': page.locator('.react-pdf__Page__textContent').inner_text(), 'errors': errors, 'screenshot': str(Path(gettempdir()) / 'reader-check.png')}))
        else:
            page.get_by_role('button', name='Hide Chapters', exact=True).click()
            canvas = page.locator('.rb-annotation-canvas--committed')

            def point(x, y):
                box = page.locator('.rb-pdf-page').bounding_box()
                return box['x'] + x * box['width'], box['y'] + y * box['height']

            def alpha(x, y):
                return canvas.evaluate('(c, p) => c.getContext("2d").getImageData(Math.round(p[0]*c.width), Math.round(p[1]*c.height), 1, 1).data[3]', [x, y])

            def frame():
                page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')

            def pen_line(y=0.3):
                page.get_by_role('button', name='Pen', exact=True).click()
                page.mouse.move(*point(0.2, y))
                page.mouse.down()
                page.mouse.move(*point(0.8, y))
                page.mouse.up()
                frame()
                assert alpha(0.5, y) > 200, 'Pen left a gap between sparse samples'

            def erase_type(name):
                page.get_by_role('button', name='Eraser', exact=True).click()
                page.get_by_role('button', name='Choose Eraser Type', exact=True).click()
                page.get_by_role('button', name=name, exact=True).click()

            pen_line()
            erase_type('Standard Eraser')
            page.mouse.move(*point(0.5, 0.25))
            page.mouse.down()
            page.mouse.move(*point(0.5, 0.35))
            frame()
            assert alpha(0.5, 0.3) == 0, 'Partial erase must render before release'
            assert alpha(0.3, 0.3) > 200 and alpha(0.7, 0.3) > 200
            page.mouse.up()
            page.keyboard.press('Control+z')
            frame()
            assert alpha(0.5, 0.3) > 200, 'One undo must restore the entire eraser gesture'
            page.keyboard.press('Control+y')
            frame()
            assert alpha(0.5, 0.3) == 0
            page.keyboard.press('Control+z')
            erase_type('Stroke Eraser')
            page.mouse.move(*point(0.5, 0.3))
            page.mouse.down()
            frame()
            assert alpha(0.3, 0.3) == 0, 'Click must erase a whole sparse stroke immediately'
            page.mouse.up()
            page.keyboard.press('Control+z')
            frame()
            assert alpha(0.5, 0.3) > 200

            # Cancellation restores the live preview without adding history.
            page.mouse.move(*point(0.5, 0.3))
            page.mouse.down()
            frame()
            page.locator('.rb-pdf-page-wrap').dispatch_event('pointercancel', {'pointerId': 1})
            page.mouse.up()
            frame()
            assert alpha(0.5, 0.3) > 200

            # Page navigation flushes, and reloading restores exactly what was saved.
            navigation = page.get_by_role('group', name='Page Navigation')
            navigation.get_by_role('button').last.click()
            frame()
            assert annotations and all(item['pageNumber'] == 1 for item in annotations.values())
            navigation.get_by_role('button').first.click()
            page.wait_for_load_state('networkidle')
            frame()
            assert alpha(0.5, 0.3) > 200
            zoom = page.get_by_role('group', name='Document Zoom')
            zoom.get_by_role('button').last.click()
            frame()
            assert alpha(0.5, 0.3) > 200, 'Zoom shifted the ink'

            # Native mouse selection, then a fast sweep through a highlighted line.
            page.get_by_role('button', name='Highlight', exact=True).click()
            line = page.locator('.react-pdf__Page__textContent span').filter(has_text='Select this sentence').first
            box = line.bounding_box()
            page.mouse.move(box['x'] + 1, box['y'] + box['height'] / 2)
            page.mouse.down()
            page.mouse.move(box['x'] + box['width'] - 1, box['y'] + box['height'] / 2, steps=10)
            page.mouse.up()
            page.locator('.rb-highlight-rect').first.wait_for()
            page.wait_for_load_state('networkidle')
            assert len(highlights) == 1, 'Mouse highlight was not saved'
            erase_type('Standard Eraser')
            box = line.bounding_box()
            x = box['x'] + box['width'] / 2
            y = box['y'] + box['height'] / 2
            page.mouse.move(x, y - 35)
            page.mouse.down()
            page.mouse.move(x, y + 35)
            frame()
            assert page.locator('.rb-highlight-rect').count() >= 2, 'Highlight must split during the drag'
            with page.expect_response(lambda response: '/highlights/' in response.url and response.request.method == 'PUT'):
                page.mouse.up()
            page.wait_for_load_state('networkidle')
            assert len(next(iter(highlights.values()))['rects']) >= 2, json.dumps({'writes': writes[-4:], 'highlights': highlights, 'rects': page.locator('.rb-highlight-rect').count()})
            with page.expect_response(lambda response: '/highlights/' in response.url and response.request.method == 'PUT'):
                page.keyboard.press('Control+z')
            expect(page.locator('.rb-highlight-rect')).to_have_count(1)
            with page.expect_response(lambda response: '/highlights/' in response.url and response.request.method == 'PUT'):
                page.keyboard.press('Control+y')
            expect(page.locator('.rb-highlight-rect')).to_have_count(2)
            erase_type('Stroke Eraser')
            box = line.bounding_box()
            x = box['x'] + box['width'] / 4
            y = box['y'] + box['height'] / 2
            page.mouse.move(x, y - 35)
            page.mouse.down()
            page.mouse.move(x, y + 35)
            frame()
            assert page.locator('.rb-highlight-rect').count() == 0
            with page.expect_response(lambda response: '/highlights/' in response.url and response.request.method == 'DELETE'):
                page.mouse.up()
            page.wait_for_load_state('networkidle')
            assert not highlights
            # Undo recreates a deleted highlight; redo must use its NEW saved ID.
            with page.expect_response(lambda response: response.url.endswith('/highlights') and response.request.method == 'POST'):
                page.keyboard.press('Control+z')
            expect(page.locator('.rb-highlight-group')).to_have_count(1)
            with page.expect_response(lambda response: '/highlights/' in response.url and response.request.method == 'DELETE'):
                page.keyboard.press('Control+y')
            expect(page.locator('.rb-highlight-group')).to_have_count(0)

            # Real touch and stylus pointer streams use the same reader handlers.
            cdp = context.new_cdp_session(page)
            for kind in ('touch', 'pen'):
                page.get_by_role('button', name='Highlight', exact=True).click()
                box = line.bounding_box()
                start = {'x': box['x'] + 1, 'y': box['y'] + box['height'] / 2}
                end = {'x': box['x'] + box['width'] - 1, 'y': start['y']}
                if kind == 'touch':
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [start]})
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [end]})
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                else:
                    for event_type, location, buttons in [('mousePressed', start, 1), ('mouseMoved', end, 1), ('mouseReleased', end, 0)]:
                        cdp.send('Input.dispatchMouseEvent', {'type': event_type, **location, 'button': 'left', 'buttons': buttons, 'clickCount': 1, 'pointerType': 'pen', 'force': 0.6 if buttons else 0})
                expect(page.locator('.rb-highlight-group')).to_have_count(1 if kind == 'touch' else 2)
                page.wait_for_load_state('networkidle')
                assert len(highlights) == (1 if kind == 'touch' else 2), f'{kind} highlight failed'
            page.get_by_role('button', name='Eraser', exact=True).click()
            page.get_by_role('button', name='Eraser Settings', exact=True).click()
            page.get_by_role('button', name='Clear Page', exact=True).click()
            expect(page.locator('.rb-highlight-group')).to_have_count(0)
            frame()
            assert alpha(0.5, 0.3) == 0
            page.keyboard.press('Control+z')
            expect(page.locator('.rb-highlight-group')).to_have_count(2)
            frame()
            assert alpha(0.5, 0.3) > 200, 'Clear page must restore pen and highlights in one undo'

            # A long coalesced pointer stream retains all samples across API-sized parts.
            page.get_by_role('button', name='Pen', exact=True).click()
            page.mouse.move(*point(0.2, 0.45))
            page.mouse.down()
            elapsed = page.locator('.rb-annotation-canvas--pen').evaluate('''canvas => {
                const box = canvas.getBoundingClientRect();
                const started = performance.now();
                const samples = Array.from({length: 6100}, (_, i) => new PointerEvent('pointermove', {
                    pointerId: 1, pointerType: 'mouse', buttons: 1,
                    clientX: box.left + (0.2 + 0.6 * (i + 1) / 6100) * box.width,
                    clientY: box.top + 0.45 * box.height
                }));
                const event = new PointerEvent('pointermove', {bubbles: true, pointerId: 1, pointerType: 'mouse', buttons: 1});
                event.getCoalescedEvents = () => samples;
                canvas.dispatchEvent(event);
                return performance.now() - started;
            }''')
            page.mouse.move(*point(0.8, 0.45))
            page.mouse.up()
            frame()
            assert alpha(0.5, 0.45) > 200
            navigation.get_by_role('button').last.click()
            page.wait_for_load_state('networkidle')
            long_parts = [a for a in annotations.values() if a['points'][0]['y'] == 0.45]
            assert len(long_parts) == 2 and sum(len(a['points']) for a in long_parts) >= 6102
            navigation.get_by_role('button').first.click()
            page.wait_for_load_state('networkidle')
            erase_type('Stroke Eraser')
            page.mouse.move(*point(0.25, 0.45))
            page.mouse.down()
            frame()
            assert alpha(0.799, 0.45) == 0, 'Stroke eraser must remove every saved part of a long gesture'
            page.mouse.up()
            page.keyboard.press('Control+z')
            frame()
            assert alpha(0.5, 0.45) > 200

            # A pending erasure restored after reload must hide its older server copy.
            annotations['pending-delete'] = {'_id': 'stale', 'clientId': 'pending-delete', 'type': 'pen', 'pageNumber': 1, 'strokeWidth': 3, 'points': [{'x': 0.2, 'y': 0.65}, {'x': 0.8, 'y': 0.65}]}
            storage_key = f'pendingAnnotations:v2:{book_id}:{chapter_id}:1'
            pending = [{'kind': 'delete', 'clientId': 'pending-delete', 'target': {'clientId': 'pending-delete'}}]
            page.add_init_script(f'sessionStorage.setItem({json.dumps(storage_key)}, {json.dumps(json.dumps(pending))});')
            page.reload()
            page.wait_for_load_state('networkidle')
            page.locator('.react-pdf__Page__textContent').wait_for()
            frame()
            assert alpha(0.5, 0.65) == 0, 'Pending erased ink reappeared after reload'
            page.screenshot(path=str(Path(gettempdir()) / 'reader-check.png'), full_page=True)
            assert not errors, errors
            print(json.dumps({'passed': 'pen, live partial/stroke erasing, cancellation, undo/redo, save/navigation/reload, long strokes, zoom, mouse/touch/stylus highlighting', 'coalesced_6100_samples_ms': round(elapsed, 1), 'api_writes': len(writes), 'page_errors': errors, 'screenshot': str(Path(gettempdir()) / 'reader-check.png')}))
        browser.close()


if __name__ == '__main__':
    main()
